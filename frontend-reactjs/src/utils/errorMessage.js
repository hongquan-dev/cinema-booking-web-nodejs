/**
 * OWASP A10-14: message to show for a failed request. The server's own message is used only for 4xx business
 * errors (400, 403, 404, 409, ...); 5xx, network errors and anything that looks like an internal detail fall back
 * to a fixed Vietnamese message.
 */
const INTERNAL_DETAIL = /SQL|could not execute|Exception|constraint|stack|at \w+ \(|relation "|ECONN|Hibernate/i;

export function getErrorMessage(error, fallback = "Đã có lỗi xảy ra, vui lòng thử lại") {
  const status = error?.response?.status;
  if (status === 429) return "Bạn thao tác quá nhiều lần, vui lòng thử lại sau";
  if (!status || status < 400 || status >= 500) return fallback;
  const data = error.response.data;
  const message = typeof data === "string" ? data : data?.message;
  if (typeof message !== "string" || !message.trim() || message.length > 200 || INTERNAL_DETAIL.test(message)) {
    return fallback;
  }
  return message;
}
