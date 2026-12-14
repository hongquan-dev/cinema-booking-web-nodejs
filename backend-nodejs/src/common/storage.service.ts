import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { createHash, createHmac, randomUUID } from 'crypto';
import { appConfig } from '../config';
import { detectImageType, ImageType } from './image-content';
import { CheckedException, messageOf } from './errors';

/**
 * Image storage on MinIO (or any S3-compatible server) - replaces Cloudinary.
 *
 * No SDK on purpose: the official `minio` package pulls dependencies with high-severity advisories
 * (decode-uri-component, stream-json) that would fail `npm audit --audit-level=high` in CI. The few S3
 * calls needed (GET/PUT/DELETE object, HEAD/PUT bucket, PUT/DELETE bucket policy) are signed here with AWS SigV4.
 *
 * Objects are stored as `<folder>/<uuid>.<ext>` and served publicly (anonymous read-only bucket policy)
 * at `${MINIO_PUBLIC_URL}/<folder>/<uuid>.<ext>`. That URL is what goes into the database.
 *
 * The *Private methods use a second bucket without anonymous access (MINIO_PRIVATE_BUCKET): only the key is stored
 * in the database and the backend serves the bytes itself, after its own access check.
 */

/** Failure talking to the storage server (network, timeout, S3 error response). Checked like Java's IOException. */
export class StorageException extends CheckedException {}

export interface StoredObject {
  /** public URL saved in the database (posterUrl, thumbnailUrl, avatar) */
  url: string;
  /** object key inside the bucket, e.g. `moviePosters/<uuid>.jpg` */
  key: string;
}

const EXT: Record<ImageType, string> = { jpeg: 'jpg', png: 'png', webp: 'webp', gif: 'gif' };
const MIME: Record<ImageType, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
const MIME_OF_EXT = Object.fromEntries((Object.keys(EXT) as ImageType[]).map((t) => [EXT[t], MIME[t]]));
/** Only keys this service generates are ever read or deleted (no path tricks, no deleting foreign objects). */
const KEY_PATTERN = /^[A-Za-z0-9_-]+\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/;
const EMPTY_SHA256 = createHash('sha256').update('').digest('hex');

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const hmac = (key: string | Buffer, data: string) => createHmac('sha256', key).update(data).digest();
/** RFC 3986 encoding required by SigV4 (encodeURIComponent leaves !'()* unescaped). */
const rfc3986 = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

@Injectable()
export class StorageService implements OnApplicationBootstrap {
  private readonly logger = new Logger('StorageService');
  private bucketReady: Promise<void> | null = null;
  private privateBucketReady: Promise<void> | null = null;

  /** Uploads an image under `folder/`. Throws Error for non-image content, StorageException for storage failures. */
  async upload(bytes: Buffer, folder: string): Promise<StoredObject> {
    const { key, contentType } = StorageService.newObject(bytes, folder);
    await this.ensureBucket();
    await this.request('PUT', `/${appConfig.storage.bucket}/${key}`, '', bytes, {
      'content-type': contentType,
      'cache-control': 'public, max-age=31536000, immutable', // keys are never reused
    });
    return { url: this.publicUrl(key), key };
  }

  /** Like upload(), into the private bucket. Returns the key, the only way to read the image again. */
  async uploadPrivate(bytes: Buffer, folder: string): Promise<string> {
    const { key, contentType } = StorageService.newObject(bytes, folder);
    await this.ensurePrivateBucket();
    await this.request('PUT', `/${appConfig.storage.privateBucket}/${key}`, '', bytes, { 'content-type': contentType });
    return key;
  }

  /** An image of the private bucket, or null when the object no longer exists. The caller checks who may see it. */
  async readPrivate(key: string): Promise<{ bytes: Buffer; contentType: string } | null> {
    if (!KEY_PATTERN.test(key)) throw new Error('Invalid storage key');
    const res = await this.request('GET', `/${appConfig.storage.privateBucket}/${key}`, '', undefined, {}, [404]);
    if (res.status === 404) return null;
    const contentType = MIME_OF_EXT[key.slice(key.lastIndexOf('.') + 1)]; // from the detected type, see newObject
    return { bytes: Buffer.from(await res.arrayBuffer()), contentType };
  }

  async removePrivate(key: string): Promise<void> {
    if (!KEY_PATTERN.test(key)) throw new Error('Invalid storage key');
    await this.request('DELETE', `/${appConfig.storage.privateBucket}/${key}`);
  }

  private static newObject(bytes: Buffer, folder: string) {
    const type = detectImageType(bytes);
    if (type == null) throw new Error('Invalid image file');
    if (!/^[A-Za-z0-9_-]+$/.test(folder)) throw new Error('Invalid storage folder: ' + folder);
    return { key: `${folder}/${randomUUID()}.${EXT[type]}`, contentType: MIME[type] };
  }

  /** Deletes an object (S3 DELETE is idempotent: a missing key is not an error). */
  async remove(key: string): Promise<void> {
    if (!KEY_PATTERN.test(key)) throw new Error('Invalid storage key');
    await this.request('DELETE', `/${appConfig.storage.bucket}/${key}`);
  }

  /**
   * Object key of a URL produced by upload() in `folder`, or null for anything else
   * (null, legacy Cloudinary URLs, external links...) - those are simply not deleted.
   */
  keyFromUrl(url: string | null | undefined, folder: string): string | null {
    if (!url) return null;
    const prefix = this.publicUrl(folder + '/');
    if (!url.startsWith(prefix)) return null;
    const key = url.substring(this.publicUrl('').length);
    return KEY_PATTERN.test(key) ? key : null;
  }

  private publicUrl(key: string): string {
    return `${appConfig.storage.publicUrl.replace(/\/+$/, '')}/${key}`;
  }

  /** At startup: make sure the bucket and its policy are right before anyone browses /media (failure only logs). */
  onApplicationBootstrap(): void {
    this.ensureBucket().catch((e) => this.logger.warn(`Bucket check failed, retried on the next upload: ${messageOf(e)}`));
  }

  /** Creates the bucket if missing and (re)applies the anonymous policy, once per process. */
  private ensureBucket(): Promise<void> {
    if (!this.bucketReady) {
      this.bucketReady = this.prepareBucket().catch((e) => {
        this.bucketReady = null; // retry on the next upload
        throw e;
      });
    }
    return this.bucketReady;
  }

  private ensurePrivateBucket(): Promise<void> {
    if (!this.privateBucketReady) {
      this.privateBucketReady = this.preparePrivateBucket().catch((e) => {
        this.privateBucketReady = null; // retry on the next upload
        throw e;
      });
    }
    return this.privateBucketReady;
  }

  private async preparePrivateBucket(): Promise<void> {
    const bucket = appConfig.storage.privateBucket;
    if (bucket === appConfig.storage.bucket) throw new Error('MINIO_PRIVATE_BUCKET must not be the public bucket');
    await this.createBucketIfMissing(bucket);
    // OWASP A01: a bucket without policy refuses anonymous users; one set by hand is removed
    await this.request('DELETE', `/${bucket}`, 'policy=', undefined, {}, [404]);
  }

  private async createBucketIfMissing(bucket: string): Promise<void> {
    const head = await this.request('HEAD', `/${bucket}`, '', undefined, {}, [404]);
    if (head.status !== 404) return;
    await this.request('PUT', `/${bucket}`);
    this.logger.log(`Created bucket "${bucket}"`);
  }

  private async prepareBucket(): Promise<void> {
    const bucket = appConfig.storage.bucket;
    await this.createBucketIfMissing(bucket);
    // OWASP A01: anonymous users may read an object by its exact key, never list the bucket. Applied to an
    // existing bucket too, so a broader policy set by hand (e.g. `mc anonymous set download`, which adds
    // s3:ListBucket and exposes every key under /media/) is replaced.
    const policy = JSON.stringify({
      Version: '2012-10-17',
      Statement: [{ Effect: 'Allow', Principal: { AWS: ['*'] }, Action: ['s3:GetObject'], Resource: [`arn:aws:s3:::${bucket}/*`] }],
    });
    await this.request('PUT', `/${bucket}`, 'policy=', Buffer.from(policy), { 'content-type': 'application/json' });
  }

  /** One SigV4-signed path-style request. Non-2xx statuses (except `allow`) throw StorageException. */
  private async request(
    method: 'GET' | 'HEAD' | 'PUT' | 'DELETE',
    path: string,
    query = '',
    body?: Buffer,
    headers: Record<string, string> = {},
    allow: number[] = [],
  ): Promise<Response> {
    const cfg = appConfig.storage;
    const base = new URL(cfg.endpoint);
    const canonicalUri = path.split('/').map(rfc3986).join('/');
    const url = new URL(base.origin + canonicalUri + (query ? '?' + query : ''));

    const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, ''); // yyyyMMddTHHmmssZ
    const day = amzDate.substring(0, 8);
    const payloadHash = body ? sha256(body) : EMPTY_SHA256;
    const signed: Record<string, string> = { ...headers, host: url.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
    const names = Object.keys(signed).map((h) => h.toLowerCase()).sort();
    const lower = Object.fromEntries(Object.entries(signed).map(([k, v]) => [k.toLowerCase(), v.trim()]));
    const canonicalRequest = [
      method,
      canonicalUri,
      query.includes('=') ? query : query ? query + '=' : '',
      names.map((h) => `${h}:${lower[h]}\n`).join(''),
      names.join(';'),
      payloadHash,
    ].join('\n');
    const scope = `${day}/${cfg.region}/s3/aws4_request`;
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n');
    const kSigning = hmac(hmac(hmac(hmac('AWS4' + cfg.secretKey, day), cfg.region), 's3'), 'aws4_request');
    const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    const { host: _host, ...sendHeaders } = lower; // fetch sets Host itself (same value as signed)
    sendHeaders.authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKey}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`;

    let res: Response;
    try {
      // OWASP A10-4: bounded by EXTERNAL_TIMEOUT_MS
      res = await fetch(url, { method, headers: sendHeaders, body, signal: AbortSignal.timeout(appConfig.externalTimeoutMs) });
    } catch (e: any) {
      const reason = e?.name === 'TimeoutError' ? 'timed out' : (e?.cause?.code ?? messageOf(e) ?? 'network error');
      throw new StorageException(`Storage ${method} failed: ${reason}`);
    }
    if (res.ok || allow.includes(res.status)) return res;
    const text = method === 'HEAD' ? '' : await res.text().catch(() => '');
    const code = /<Code>([^<]+)<\/Code>/.exec(text)?.[1];
    throw new StorageException(`Storage ${method} failed: ${res.status}${code ? ' ' + code : ''}`);
  }
}
