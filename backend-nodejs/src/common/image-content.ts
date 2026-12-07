/*
 * OWASP A10-5 / A04 (NOT IN JAVA): every image upload (avatar, movie poster, post thumbnail) is checked on its
 * content (magic bytes); the client-supplied MIME type and file name are not trusted.
 */

export type ImageType = 'jpeg' | 'png' | 'webp' | 'gif';

/** All image formats accepted for uploads. */
export const IMAGE_TYPES: readonly ImageType[] = ['jpeg', 'png', 'webp', 'gif'];

/** The image format from the magic bytes, or null when the content is not a JPEG, PNG, WebP or GIF image. */
export function detectImageType(buf: Buffer | null | undefined): ImageType | null {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  const head = buf.toString('latin1', 0, 6);
  if (head === 'GIF87a' || head === 'GIF89a') return 'gif';
  return null;
}

/** True when the content really is an image of one of the allowed formats (default: JPEG, PNG, WebP, GIF). */
export function isImageContent(buf: Buffer | null | undefined, allowed: readonly ImageType[] = IMAGE_TYPES): boolean {
  const type = detectImageType(buf);
  return type != null && allowed.includes(type);
}
