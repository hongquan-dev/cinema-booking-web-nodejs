// Customer care chat: pure helpers shared by the customer's chat box and the admin page.
// A page is { messages (oldest first), hasMore (older ones exist on the server) }.

export const SUPPORT_MESSAGE_MAX = 2000;

// Same limits as the server (SUPPORT_IMAGE_TYPES, MAX_FILE_SIZE_MB), which checks the content of the file itself
export const SUPPORT_IMAGE_TYPES = Object.freeze(["image/jpeg", "image/png", "image/webp"]);
export const SUPPORT_IMAGE_MAX_MB = Number(import.meta.env?.VITE_MAX_FILE_SIZE_MB) || 5;

/** Vietnamese error for a picture the server would refuse, or null when it may be sent. */
export function supportImageError(file) {
  if (!file || file.size === 0) return "Tệp ảnh trống, vui lòng chọn ảnh khác";
  if (!SUPPORT_IMAGE_TYPES.includes(file.type)) return "Chỉ gửi được ảnh JPG, PNG hoặc WebP";
  if (file.size > SUPPORT_IMAGE_MAX_MB * 1024 * 1024) return `Ảnh tối đa ${SUPPORT_IMAGE_MAX_MB}MB, vui lòng chọn ảnh nhỏ hơn`;
  return null;
}

/** One line for the conversation list: "[Hình ảnh]" stands for the picture. */
export const messagePreview = (message) =>
  [message?.hasImage && "[Hình ảnh]", message?.content].filter(Boolean).join(" ");

/** Adds messages without duplicates (a sent message arrives twice: POST answer + stream), in id order. */
export function mergeMessages(current, incoming) {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/**
 * Merges the latest page, reloaded after a reconnection. If so many messages were missed that it does not reach the
 * ones already shown, they are dropped ("load older" brings them back) rather than leaving a hole in the middle.
 */
export function mergeLatestPage(page, latest) {
  const lastShown = page.messages.at(-1);
  if (!lastShown) return latest;
  if (latest.hasMore && latest.messages[0].id > lastShown.id) return latest;
  return { messages: mergeMessages(page.messages, latest.messages), hasMore: page.hasMore };
}

/** Id of the last message written by the other side (0 = none): what "mark as read" sends. */
export const lastIncomingId = (messages, self) => messages.findLast((m) => m.senderRole !== self)?.id ?? 0;

/** "2026-12-14T09:05:30" (cinema's local time) -> "09:05" today, "13/12 09:05" another day. */
export function formatMessageTime(createdAt, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(createdAt ?? "");
  if (!m) return "";
  const [, year, month, day, time] = m;
  const isToday = Number(year) === now.getFullYear() && Number(month) === now.getMonth() + 1 && Number(day) === now.getDate();
  return isToday ? time : `${day}/${month} ${time}`;
}

export const customerName = (customer) => customer?.fullName?.trim() || customer?.username || "Khách hàng";

/** Text of an unread badge, "" when there is nothing to show. */
export const badgeText = (count) => (count > 99 ? "99+" : count > 0 ? String(count) : "");
