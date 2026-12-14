/**
 * OWASP A10-14: message to show for a failed request. The server's own message is used only for 4xx business
 * errors (400, 403, 404, 409, ...) when it is a short plain string; 5xx, network errors, objects/arrays, HTML pages,
 * stack traces and anything that looks like an internal detail fall back to a fixed Vietnamese message.
 * Known machine-readable `code`s and known English backend messages are translated to Vietnamese.
 */
export const DEFAULT_ERROR_MESSAGE = "Đã có lỗi xảy ra, vui lòng thử lại";
export const RATE_LIMIT_MESSAGE = "Bạn thao tác quá nhiều lần, vui lòng thử lại sau";
export const NETWORK_ERROR_MESSAGE = "Không thể kết nối tới máy chủ, vui lòng kiểm tra mạng và thử lại";

// Stable error codes sent by the backend (`{ code, message }`)
export const ERROR_CODE_MESSAGES = Object.freeze({
  EMAIL_NOT_VERIFIED: "Bạn cần xác thực email trước khi thực hiện thao tác này",
  ADMIN_CANNOT_BOOK: "Tài khoản quản trị không được đặt vé",
  PENDING_ORDER_EXISTS: "Bạn đang có một đơn hàng chưa thanh toán. Hãy thanh toán tiếp hoặc hủy đơn đó trước khi đặt vé mới",
  // OWASP A07-9
  MFA_REQUIRED: "Vui lòng nhập mã xác thực 6 số từ ứng dụng Authenticator",
  MFA_SETUP_REQUIRED: "Tài khoản quản trị cần bật xác thực hai bước trước khi tiếp tục",
  // Counter check-in (CheckinErrorCode)
  CHECKIN_ORDER_NOT_FOUND: "Không tìm thấy đơn hàng",
  CHECKIN_NOT_BOOKED: "Chỉ đơn hàng đã thanh toán mới được check-in",
  CHECKIN_ALREADY_DONE: "Đơn hàng này đã được check-in",
  CHECKIN_TOO_EARLY: "Chưa tới giờ check-in",
  CHECKIN_TOO_LATE: "Suất chiếu đã kết thúc, không thể check-in",
  CHECKIN_INVALID_CODE: "Mã check-in không hợp lệ hoặc đã hết hạn. Hãy nhờ nhân viên tạo mã mới",
  CHECKIN_WRONG_USER: "Đơn hàng này không thuộc tài khoản của bạn. Hãy đăng nhập đúng tài khoản đã đặt vé",
  CHECKIN_SESSION_NOT_FOUND: "Phiên check-in không tồn tại",
  CHECKIN_NOT_CHECKED_IN: "Đơn hàng chưa check-in nên chưa thể in vé",
  // Customer care chat (SupportErrorCode)
  SUPPORT_EMPTY_MESSAGE: "Vui lòng nhập nội dung tin nhắn",
  SUPPORT_INVALID_IMAGE: "Chỉ gửi được ảnh JPG, PNG hoặc WebP",
  SUPPORT_IMAGE_NOT_FOUND: "Không tìm thấy ảnh",
  SUPPORT_MESSAGE_TOO_LONG: "Tin nhắn tối đa 2000 ký tự",
  SUPPORT_ADMIN_NOT_ALLOWED: "Tài khoản quản trị trả lời khách trong trang Chăm sóc khách hàng",
  SUPPORT_CONVERSATION_NOT_FOUND: "Không tìm thấy hội thoại",
});

// Known English backend messages → Vietnamese
export const KNOWN_MESSAGES = Object.freeze({
  "Bank transfer payment is not available at the moment.": "Thanh toán VietQR hiện chưa sẵn sàng, vui lòng chọn phương thức khác",
  "Old password is incorrect": "Mật khẩu cũ không chính xác",
  "Current password is incorrect": "Mật khẩu hiện tại không đúng",
  "Current password is required to change the email": "Vui lòng nhập mật khẩu hiện tại để đổi email",
  "Email already exists in the system": "Email đã có người sử dụng",
  "Phone number already exists in the system": "Số điện thoại đã có người sử dụng",
  "Invalid authentication code": "Mã xác thực không đúng",
  "Current password or authentication code is incorrect": "Mật khẩu hiện tại hoặc mã xác thực không đúng",
  "Two-factor authentication is already enabled": "Xác thực hai bước đã được bật",
  "Two-factor authentication is not enabled": "Xác thực hai bước chưa được bật",
  "Start the two-factor setup first": "Vui lòng bắt đầu cài đặt xác thực hai bước trước",
  "Update avatar failed: Only JPEG, PNG or WebP images are allowed": "Ảnh đại diện chỉ hỗ trợ định dạng JPG, PNG hoặc WebP",
  "Update avatar failed: File is too large": "Ảnh đại diện vượt quá dung lượng cho phép",
  "Update avatar failed: File is empty": "Tệp ảnh trống, vui lòng chọn ảnh khác",
});

const MAX_MESSAGE_LENGTH = 200;
const INTERNAL_DETAIL = /SQL|could not execute|Exception|constraint|stack|at \w+ \(|\n\s+at |relation "|ECONN|Hibernate|TypeORM|QueryFailed|undefined|null\b|\[object /i;
const HTML_LIKE = /<\s*[a-z!/]/i;

const statusOf = (error) => error?.response?.status;

// Machine-readable code of a 4xx error (string), or null
export function getErrorCode(error) {
  const code = error?.response?.data?.code;
  return typeof code === "string" ? code : null;
}

// True when `message` is safe to show verbatim (short plain text, no markup or internal detail)
export function isDisplayableMessage(message) {
  return (
    typeof message === "string" &&
    message.trim().length > 0 &&
    message.length <= MAX_MESSAGE_LENGTH &&
    !HTML_LIKE.test(message) &&
    !INTERNAL_DETAIL.test(message)
  );
}

export function getErrorMessage(error, fallback = DEFAULT_ERROR_MESSAGE) {
  const status = statusOf(error);
  if (status === 429) return RATE_LIMIT_MESSAGE;
  if (!status) return error?.response === undefined && error?.request ? NETWORK_ERROR_MESSAGE : fallback;
  if (status < 400 || status >= 500) return fallback;

  const code = getErrorCode(error);
  if (code && Object.hasOwn(ERROR_CODE_MESSAGES, code)) return ERROR_CODE_MESSAGES[code];

  const data = error.response.data;
  const message = typeof data === "string" ? data : typeof data?.message === "string" ? data.message : null;
  if (message !== null && Object.hasOwn(KNOWN_MESSAGES, message.trim())) return KNOWN_MESSAGES[message.trim()];
  if (!isDisplayableMessage(message)) return fallback;
  return message.trim();
}
