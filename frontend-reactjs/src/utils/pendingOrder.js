/**
 * Helpers for the user's unpaid (PENDING) order. Times from the server are local date-times without a zone
 * ("2026-12-10T09:45:00"), read in the browser's zone like every other date of the app.
 */

// Seconds left until `expiresAt` (0 when past or invalid)
export function remainingSeconds(expiresAt, now = Date.now()) {
  if (typeof expiresAt !== "string" || !expiresAt) return 0;
  const end = new Date(expiresAt).getTime();
  if (Number.isNaN(end)) return 0;
  return Math.max(0, Math.floor((end - now) / 1000));
}

// 125 -> "02:05"
export function formatCountdown(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// "2026-12-10T09:30:00" -> "09:30 - 10/12/2026"
export function formatShowtime(startTime) {
  if (typeof startTime !== "string" || !startTime) return "";
  const d = new Date(startTime);
  if (Number.isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return `${time} - ${d.toLocaleDateString("en-GB")}`;
}
