import fs from 'fs';
import os from 'os';
import path from 'path';
import multer from 'multer';
import { AppError } from './error_handler';

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_LISTING_IMAGES = 15;
export const MAX_VIDEO_SIZE_BYTES = 120 * 1024 * 1024; // 120 MB
export const MAX_VIDEO_DURATION_SECONDS = 300; // 5 minutes

// Released mobile app builds label every multipart file with this generic type.
// It is accepted here because the real format is always verified from the file
// signature before anything is stored.
const GENERIC_BINARY_MIME_TYPE = 'application/octet-stream';

const ALLOWED_MIME_TYPES = new Set([
  GENERIC_BINARY_MIME_TYPE,
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  GENERIC_BINARY_MIME_TYPE,
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
  'video/3gpp',
]);

export function detectImageMimeType(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export function validateUploadedImageFile(file: Express.Multer.File): void {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
    throw new AppError(
      400,
      `Unsupported image format (${file.mimetype}). Allowed formats: JPEG, PNG, WebP`,
    );
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES || file.buffer.length > MAX_IMAGE_SIZE_BYTES) {
    throw new AppError(413, 'Image file exceeds maximum allowed size (5MB)');
  }

  const detectedMime = detectImageMimeType(file.buffer);
  if (!detectedMime) {
    throw new AppError(
      400,
      'Invalid image content: file signature does not match JPEG, PNG, or WebP',
    );
  }
}

export const imageUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: MAX_LISTING_IMAGES,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      return cb(
        new AppError(
          400,
          `Unsupported image format (${file.mimetype}). Allowed formats: JPEG, PNG, WebP`,
        ),
      );
    }
    return cb(null, true);
  },
});

export function detectVideoMimeType(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // ISO BMFF / MP4 / MOV / M4V / 3GP: ....ftyp
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'video/mp4';
  }

  // WebM / Matroska: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return 'video/webm';
  }

  return null;
}

export function validateUploadedVideoFile(file: Express.Multer.File): void {
  if (!ALLOWED_VIDEO_MIME_TYPES.has(file.mimetype.toLowerCase())) {
    throw new AppError(
      400,
      `Unsupported video format (${file.mimetype}). Allowed formats: MP4, MOV, WebM, M4V, 3GP`,
    );
  }

  const actualSize = file.buffer ? file.buffer.length : file.size;
  if (file.size > MAX_VIDEO_SIZE_BYTES || actualSize > MAX_VIDEO_SIZE_BYTES) {
    throw new AppError(
      413,
      'Video file exceeds maximum allowed size (120MB / 5 min max)',
    );
  }

  let header = file.buffer;
  if (!header && file.path) {
    const fd = fs.openSync(file.path, 'r');
    try {
      header = Buffer.alloc(16);
      fs.readSync(fd, header, 0, 16, 0);
    } finally {
      fs.closeSync(fd);
    }
  }
  const detected = header ? detectVideoMimeType(header) : null;
  if (!detected) {
    throw new AppError(
      400,
      'Invalid video content: file signature does not match MP4, MOV, or WebM',
    );
  }
}

export const videoUploadMiddleware = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, os.tmpdir()),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').slice(0, 10) || '.mp4';
      cb(null, `lm_vid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: {
    fileSize: MAX_VIDEO_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_VIDEO_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      return cb(
        new AppError(
          400,
          `Unsupported video format (${file.mimetype}). Allowed formats: MP4, MOV, WebM, M4V, 3GP`,
        ),
      );
    }
    return cb(null, true);
  },
});
