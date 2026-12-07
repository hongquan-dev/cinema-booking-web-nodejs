import type { Request } from 'express';
import { SpringHttpError } from '../../../common/errors';
import { isImageContent } from '../../../common/image-content';
import { ResponseEntity } from '../../../common/response-entity';
import { JType, readValueLenient } from './jackson';

/**
 * @RequestBody X x (required) read by Spring's MappingJackson2HttpMessageConverter.
 * Wrong content type (415), missing/empty/`null` body or any Jackson failure (400) all end
 * as 401 with an empty body in the Java app (see SpringErrorFilter).
 */
export function requestBody(req: Request, type: JType): any {
  const ct = req.headers['content-type'];
  if (!ct || !/^application\/([^;]*\+)?json\s*(;|$)/i.test(ct)) throw new SpringHttpError(415);
  if (req.body === undefined || req.headers['content-length'] === '0') throw new SpringHttpError(400);
  let value: any;
  try {
    value = readValueLenient(JSON.stringify(req.body), type);
  } catch {
    throw new SpringHttpError(400);
  }
  if (value === null) throw new SpringHttpError(400); // "Required request body is missing"
  return value;
}

/** The request must be multipart (consumes = MULTIPART_FORM_DATA_VALUE), otherwise 415 -> 401. */
export function requireMultipart(req: Request) {
  const ct = req.headers['content-type'];
  if (!ct || !/^multipart\/form-data/i.test(ct)) throw new SpringHttpError(415);
}

function partText(file: Express.Multer.File): string {
  const charset = /charset=([^;]+)/i.exec(file.mimetype ?? '')?.[1]?.trim().toLowerCase();
  if (charset && ['iso-8859-1', 'latin1', 'us-ascii'].includes(charset)) return file.buffer.toString('latin1');
  return file.buffer.toString('utf8');
}

/**
 * @RequestPart("name") String value (required): the part may be a plain form field or a
 * file-like part (the frontend sends a Blob with type application/json). An absent or
 * empty part -> MissingServletRequestPartException / empty body -> 401.
 */
export function requiredStringPart(req: Request, files: Express.Multer.File[] | undefined, name: string): string {
  const file = (files ?? []).find((f) => f.fieldname === name);
  let value: string | undefined;
  if (file) value = partText(file);
  else {
    const v = (req.body ?? {})[name];
    value = Array.isArray(v) ? v[0] : v;
  }
  if (value === undefined || value === null || value === '') throw new SpringHttpError(400);
  return value;
}

/** @RequestPart(value = "file", required = false) MultipartFile file: only parts that carry a filename. */
export function optionalFilePart(files: Express.Multer.File[] | undefined, name: string): Express.Multer.File | null {
  return (files ?? []).find((f) => f.fieldname === name) ?? null;
}

export const IMAGE_ONLY_MESSAGE = 'Only JPEG, PNG, WebP or GIF images are allowed';

/**
 * OWASP A10-5/A04 (NOT IN JAVA): admin image uploads (movie poster, post thumbnail) get the same magic-byte check
 * as the avatar. Returns the 400 answer when a non-empty file is not a JPEG/PNG/WebP/GIF image, else null.
 */
export function rejectNonImage(file: Express.Multer.File | null): ResponseEntity | null {
  if (file == null || !(file.size > 0)) return null;
  return isImageContent(file.buffer) ? null : ResponseEntity.status(400, { message: IMAGE_ONLY_MESSAGE });
}

/**
 * spring.servlet.multipart.max-file-size / max-request-size = 5MB.
 * OWASP A02-6: at most the JSON part + the image ("movie"/"post" + "file") and a few text fields.
 */
export const MULTIPART_LIMITS = {
  limits: { fileSize: 5 * 1024 * 1024, fieldSize: 5 * 1024 * 1024, files: 2, fields: 10 },
};

/** Spring Data's escaping for derived `...Containing` LIKE parameters (escape character '\'). */
export { likeContaining } from '../../../common/sql-like';
