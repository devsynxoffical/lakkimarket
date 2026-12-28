import { PrismaClient } from '@prisma/client';
import { NextFunction, Response, Router } from 'express';
import multer from 'multer';
import {
  CloudinaryProvider,
  defaultCloudinaryProvider,
} from '../../config/cloudinary';
import {
  FirebaseAuthProvider,
  FirebaseMessagingProvider,
} from '../../config/firebase';
import {
  AuthenticatedRequest,
  createAuthMiddleware,
} from '../../middleware/auth.middleware';
import { AppError } from '../../middleware/error_handler';
import { detectImageMimeType } from '../../middleware/upload.middleware';
import { sendSuccess } from '../../utils/api_response';
import { PaymentService } from './payment.service';
import {
  createAdPaymentReceiptSchema,
  createPaymentSchema,
  listMyPaymentsQuerySchema,
} from './payment.validation';

const proofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    // The generic type is sent by released app builds; the real format is
    // verified from the file signature in the route handler.
    const allowed = new Set([
      'application/octet-stream',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
    ]);
    if (allowed.has(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'Only JPEG, PNG, or WebP receipt images are allowed'));
    }
  },
});

export function createPaymentRouter(
  prisma: PrismaClient,
  firebaseAuth: FirebaseAuthProvider,
  firebaseMessaging?: FirebaseMessagingProvider,
  cloudinary: CloudinaryProvider = defaultCloudinaryProvider,
): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware({ prisma, firebaseAuth });
  const service = new PaymentService(prisma, firebaseMessaging);

  router.post(
    '/upload-proof',
    requireAuth,
    proofUpload.single('proof'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!req.authUser) throw new AppError(401, 'Authentication required');
        if (!req.file?.buffer) {
          throw new AppError(400, 'Receipt image file ("proof") is required');
        }
        if (!detectImageMimeType(req.file.buffer)) {
          throw new AppError(
            400,
            'Only JPEG, PNG, or WebP receipt images are allowed',
          );
        }
        const uploaded = await cloudinary.uploadImage(req.file.buffer, {
          folder: `lakki-market/payment-proofs/${req.authUser.id}`,
          publicId: `proof_${Date.now()}`,
        });
        return sendSuccess(
          res,
          { url: uploaded.url, publicId: uploaded.publicId },
          'Payment receipt image uploaded',
          201,
        );
      } catch (err) {
        return next(err);
      }
    },
  );

  router.post(
    '/',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!req.authUser) throw new AppError(401, 'Authentication required');
        const payload = createPaymentSchema.parse(req.body ?? {});
        const created = await service.submitPayment(req.authUser.id, payload);
        return sendSuccess(
          res,
          created,
          'Payment submitted and pending verification',
          201,
        );
      } catch (err) {
        return next(err);
      }
    },
  );

  router.post(
    '/ad-receipt',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!req.authUser) throw new AppError(401, 'Authentication required');
        const payload = createAdPaymentReceiptSchema.parse(req.body ?? {});
        const created = await service.submitAdPaymentReceipt(
          req.authUser.id,
          payload,
        );
        return sendSuccess(
          res,
          created,
          'Ad payment receipt submitted and pending verification',
          201,
        );
      } catch (err) {
        return next(err);
      }
    },
  );

  router.get(
    '/my',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!req.authUser) throw new AppError(401, 'Authentication required');
        const query = listMyPaymentsQuerySchema.parse(req.query);
        const result = await service.listMyPayments(req.authUser.id, query);
        return sendSuccess(res, result, 'Payments fetched');
      } catch (err) {
        return next(err);
      }
    },
  );

  router.get(
    '/:id',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!req.authUser) throw new AppError(401, 'Authentication required');
        const payment = await service.getMyPaymentById(
          req.authUser.id,
          String(req.params.id),
        );
        return sendSuccess(res, payment, 'Payment fetched');
      } catch (err) {
        return next(err);
      }
    },
  );

  router.post(
    '/webhook',
    (_req, _res, next: NextFunction) => {
      // Online payment gateway webhooks (JazzCash / EasyPaisa / Stripe) require
      // provider-specific merchant/signing secrets configured in environment variables.
      return next(
        new AppError(
          503,
          'Automated payment gateway webhook is not configured; manual verification is active',
        ),
      );
    },
  );

  return router;
}
