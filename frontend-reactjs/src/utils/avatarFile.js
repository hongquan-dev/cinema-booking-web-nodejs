/**
 * Avatar upload: the backend only accepts JPEG, PNG or WebP (checked on the file content) up to MAX_FILE_SIZE_MB.
 * This check only gives the user a clear message before uploading; the server check stays authoritative.
 */
export const AVATAR_TYPES = Object.freeze(["image/jpeg", "image/png", "image/webp"]);
export const AVATAR_ACCEPT = AVATAR_TYPES.join(",");
export const AVATAR_MAX_MB = Number(import.meta.env?.VITE_MAX_FILE_SIZE_MB) || 5;

export const AVATAR_TYPE_ERROR = "Ảnh đại diện chỉ hỗ trợ định dạng JPG, PNG hoặc WebP";

// Vietnamese error for a file the backend would refuse, or null when it may be uploaded
export function avatarFileError(file, maxMb = AVATAR_MAX_MB) {
  if (!file || file.size === 0) return "Tệp ảnh trống, vui lòng chọn ảnh khác";
  if (!AVATAR_TYPES.includes(file.type)) return AVATAR_TYPE_ERROR;
  if (file.size > maxMb * 1024 * 1024) return `Ảnh đại diện tối đa ${maxMb}MB, vui lòng chọn ảnh nhỏ hơn`;
  return null;
}
