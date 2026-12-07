import { Injectable } from '@nestjs/common';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import { appConfig } from '../config';
import { withTimeout } from './timeout';

/**
 * Port of the Cloudinary bean (CloudinaryConfig.java).
 *   Java: cloudinary.uploader().upload(file.getBytes(), ObjectUtils.asMap("folder", "x"))  -> Map (secure_url, public_id, url, ...)
 *   Node: await this.cloudinary.upload(file.buffer, { folder: 'x' })                        -> same keys
 *   Java: cloudinary.uploader().destroy(publicId, ObjectUtils.emptyMap())
 *   Node: await this.cloudinary.destroy(publicId)
 * With the placeholder credentials in .env every call fails at runtime (same as the Java app).
 */
@Injectable()
export class CloudinaryService {
  private configured = false;

  private client() {
    if (!this.configured) {
      cloudinary.config({
        cloud_name: appConfig.cloudinary.cloudName,
        api_key: appConfig.cloudinary.apiKey,
        api_secret: appConfig.cloudinary.apiSecret,
        secure: true,
      });
      this.configured = true;
    }
    return cloudinary;
  }

  /** OWASP A10-4: both calls are bounded by EXTERNAL_TIMEOUT_MS (SDK timeout + withTimeout as a safety net). */
  upload(bytes: Buffer, options: Record<string, unknown> = {}): Promise<UploadApiResponse> {
    const ms = appConfig.externalTimeoutMs;
    const upload = new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = this.client().uploader.upload_stream({ timeout: ms, ...options }, (err, result) => {
        if (err || !result) reject(new Error(err?.message ?? 'Upload failed'));
        else resolve(result);
      });
      stream.end(bytes);
    });
    return withTimeout(upload, ms, 'Cloudinary upload');
  }

  async destroy(publicId: string, options: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const ms = appConfig.externalTimeoutMs;
    try {
      return await withTimeout(this.client().uploader.destroy(publicId, { timeout: ms, ...options } as Record<string, unknown>), ms, 'Cloudinary destroy');
    } catch (err: any) {
      throw new Error(err?.message ?? String(err));
    }
  }
}
