// Counter check-in helpers (QR content, error messages). Backend: modules/account/checkin.
import { getErrorCode, getErrorMessage } from "./errorMessage.js";

export const CHECKIN_PATH = "/checkin";
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const SHORT_CODE_PATTERN = /^\d{6}$/;

// URL put in the QR code: opens the check-in page directly, also from the phone's own camera app
export function buildCheckinUrl(token, origin = window.location.origin) {
    return `${origin}${CHECKIN_PATH}?t=${encodeURIComponent(token)}`;
}

export const isCheckinToken = (value) => typeof value === "string" && TOKEN_PATTERN.test(value);

// "123 456" / "123456" -> "123456", anything else -> null
export function normalizeShortCode(value) {
    const digits = String(value ?? "").replace(/\s+/g, "");
    return SHORT_CODE_PATTERN.test(digits) ? digits : null;
}

/**
 * Text read from a QR code -> { token } | { code } | null.
 * Accepts only our own check-in URL (same origin, /checkin?t=...), a bare token or a 6-digit code:
 * a QR code pointing elsewhere is never followed.
 */
export function parseCheckinPayload(text, origin = window.location.origin) {
    const value = String(text ?? "").trim();
    if (isCheckinToken(value)) return { token: value };
    const code = normalizeShortCode(value);
    if (code) return { code };
    try {
        const url = new URL(value);
        if (url.origin !== origin || url.pathname !== CHECKIN_PATH) return null;
        const token = url.searchParams.get("t");
        return isCheckinToken(token) ? { token } : null;
    } catch {
        return null;
    }
}

// "2026-12-13T19:30:00" -> "19:30"
export function formatHm(localDateTime) {
    const m = /T(\d{2}):(\d{2})/.exec(String(localDateTime ?? ""));
    return m ? `${m[1]}:${m[2]}` : "";
}

// "2026-12-13T19:30:00" -> "13/12/2026"
export function formatDmy(localDateTime) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(localDateTime ?? ""));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

export function checkinErrorMessage(error, fallback = "Không thể check-in, vui lòng thử lại") {
    const code = getErrorCode(error);
    if (code === "CHECKIN_TOO_EARLY") {
        const opensAt = formatHm(error?.response?.data?.opensAt);
        if (opensAt) return `Chưa tới giờ check-in. Check-in mở lúc ${opensAt} (trước giờ chiếu 30 phút)`;
    }
    if (error?.response?.status === 503) return "Tính năng check-in chưa sẵn sàng trên máy chủ";
    return getErrorMessage(error, fallback);
}

export const CHECKIN_METHOD_LABELS = Object.freeze({
    QR: "Quét mã QR",
    CODE: "Nhập mã 6 số",
    MANUAL: "Nhân viên check-in thủ công",
});
