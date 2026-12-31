import fs from 'node:fs';
import { v2 as cloudinary } from 'cloudinary';
import { AppError } from '../middleware/error_handler';
import { env } from './env';

export interface CloudinaryUploadOptions {
  folder: string;
  publicId: string;
}

export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
}

export interface CloudinaryProvider {
  isConfigured(): boolean;
  uploadImage(
    buffer: Buffer,
    options: CloudinaryUploadOptions,
  ): Promise<CloudinaryUploadResult>;
  deleteImage(publicId: string): Promise<void>;
  /** Stores a photo that has no public link. Returns its storage key. */
  uploadPrivateImage(
    buffer: Buffer,
    options: CloudinaryUploadOptions,
  ): Promise<string>;
  readPrivateImage(
    publicId: string,
  ): Promise<{ data: Buffer; contentType: string }>;
  deletePrivateImage(publicId: string): Promise<void>;
  uploadVideo?(
    buffer: Buffer,
    options: CloudinaryUploadOptions,
  ): Promise<CloudinaryUploadResult>;
  uploadVideoFromPath?(
    filePath: string,
    options: CloudinaryUploadOptions,
  ): Promise<CloudinaryUploadResult>;
  deleteVideo?(publicId: string): Promise<void>;
}

let configured = false;

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME &&
      env.CLOUDINARY_API_KEY &&
      env.CLOUDINARY_API_SECRET,
  );
}

function ensureCloudinaryConfigured(): void {
  if (!isCloudinaryConfigured()) {
    throw new AppError(
      503,
      'Cloudinary image storage is not configured on the server',
    );
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }
}

export async function uploadImageToCloudinary(
  buffer: Buffer,
  options: CloudinaryUploadOptions,
): Promise<CloudinaryUploadResult> {
  ensureCloudinaryConfigured();

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder,
        public_id: options.publicId,
        resource_type: 'image',
        overwrite: false,
        unique_filename: false,
        transformation: [{ quality: 'auto', fetch_format: 'auto' }],
      },
      (error, result) => {
        if (error || !result) {
          return reject(
            new AppError(
              502,
              `Image upload to Cloudinary failed: ${error?.message ?? 'Unknown error'}`,
            ),
          );
        }
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      },
    );

    stream.end(buffer);
  });
}

export async function deleteImageFromCloudinary(publicId: string): Promise<void> {
  if (!isCloudinaryConfigured() || !publicId) return;
  ensureCloudinaryConfigured();
  await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
}

// "authenticated" files can only be opened with a link signed by this server.
const PRIVATE_IMAGE = {
  resource_type: 'image',
  type: 'authenticated',
} as const;

export async function uploadPrivateImageToCloudinary(
  buffer: Buffer,
  options: CloudinaryUploadOptions,
): Promise<string> {
  ensureCloudinaryConfigured();

  return new Promise<string>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        ...PRIVATE_IMAGE,
        folder: options.folder,
        public_id: options.publicId,
        overwrite: false,
        unique_filename: false,
      },
      (error, result) => {
        if (error || !result) {
          return reject(
            new AppError(
              502,
              `Image upload to Cloudinary failed: ${error?.message ?? 'Unknown error'}`,
            ),
          );
        }
        return resolve(result.public_id);
      },
    );
    stream.end(buffer);
  });
}

/** Reads the photo here so that its signed link never leaves the server. */
export async function readPrivateImageFromCloudinary(
  publicId: string,
): Promise<{ data: Buffer; contentType: string }> {
  ensureCloudinaryConfigured();
  const url = cloudinary.url(publicId, {
    ...PRIVATE_IMAGE,
    sign_url: true,
    secure: true,
  });
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(
    () => null,
  );
  if (!res?.ok) throw new AppError(502, 'Could not load the photo');
  return {
    data: Buffer.from(await res.arrayBuffer()),
    contentType: res.headers.get('content-type') ?? 'image/jpeg',
  };
}

export async function deletePrivateImageFromCloudinary(
  publicId: string,
): Promise<void> {
  if (!isCloudinaryConfigured() || !publicId) return;
  ensureCloudinaryConfigured();
  await cloudinary.uploader.destroy(publicId, {
    ...PRIVATE_IMAGE,
    invalidate: true,
  });
}

export async function uploadVideoToCloudinary(
  buffer: Buffer,
  options: CloudinaryUploadOptions,
): Promise<CloudinaryUploadResult> {
  ensureCloudinaryConfigured();

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder,
        public_id: options.publicId,
        resource_type: 'video',
        timeout: 300000,
        overwrite: false,
        unique_filename: false,
      },
      (error, result) => {
        if (error || !result) {
          return reject(
            new AppError(
              502,
              `Video upload to Cloudinary failed: ${error?.message ?? 'Unknown error'}`,
            ),
          );
        }
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      },
    );

    stream.end(buffer);
  });
}

export async function uploadVideoFileToCloudinary(
  filePath: string,
  options: CloudinaryUploadOptions,
): Promise<CloudinaryUploadResult> {
  ensureCloudinaryConfigured();
  const stat = await fs.promises.stat(filePath);
  const uploadOpts = {
    folder: options.folder,
    public_id: options.publicId,
    resource_type: 'video' as const,
    timeout: 300000,
    overwrite: false,
    unique_filename: false,
  };

  if (stat.size <= 95 * 1024 * 1024) {
    const result = await cloudinary.uploader.upload(filePath, uploadOpts);
    return {
      url: result.secure_url,
      publicId: result.public_id,
    };
  }

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    cloudinary.uploader.upload_large(
      filePath,
      {
        ...uploadOpts,
        chunk_size: 20_000_000,
      },
      (error, result) => {
        if (error || !result) {
          return reject(
            new AppError(
              502,
              `Video upload to Cloudinary failed: ${error?.message ?? 'Unknown error'}`,
            ),
          );
        }
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      },
    );
  });
}

export async function deleteVideoFromCloudinary(publicId: string): Promise<void> {
  if (!isCloudinaryConfigured() || !publicId) return;
  ensureCloudinaryConfigured();
  await cloudinary.uploader.destroy(publicId, { resource_type: 'video' });
}

export const defaultCloudinaryProvider: CloudinaryProvider = {
  isConfigured: isCloudinaryConfigured,
  uploadImage: uploadImageToCloudinary,
  deleteImage: deleteImageFromCloudinary,
  uploadPrivateImage: uploadPrivateImageToCloudinary,
  readPrivateImage: readPrivateImageFromCloudinary,
  deletePrivateImage: deletePrivateImageFromCloudinary,
  uploadVideo: uploadVideoToCloudinary,
  uploadVideoFromPath: uploadVideoFileToCloudinary,
  deleteVideo: deleteVideoFromCloudinary,
};

/** Small JPEG copies for the automatic check. Signed, so they always load. */
const CHECK_COPY = {
  sign_url: true,
  secure: true,
  format: 'jpg',
  transformation: [{ width: 448, height: 448, crop: 'limit', quality: 85 }],
};

export function pictureCheckUrl(publicId: string): string {
  ensureCloudinaryConfigured();
  return cloudinary.url(publicId, { ...CHECK_COPY, resource_type: 'image' });
}

/** Three moments of a video. */
export function videoCheckUrls(publicId: string): string[] {
  ensureCloudinaryConfigured();
  return ['10p', '50p', '90p'].map((moment) =>
    cloudinary.url(publicId, {
      ...CHECK_COPY,
      resource_type: 'video',
      transformation: [
        { start_offset: moment },
        ...CHECK_COPY.transformation,
      ],
    }),
  );
}
