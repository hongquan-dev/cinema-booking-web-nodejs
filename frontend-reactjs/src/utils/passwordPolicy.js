// Mirrors checkPasswordPolicy() in backend-nodejs/src/common/validation.ts (OWASP A07-3, NIST SP 800-63B):
// length matters, no composition rules, every character (spaces, Unicode, ...) is allowed.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;

const COMMON_PASSWORDS = new Set([
    '12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', '12341234', '11223344',
    'password', 'password1', 'password123', 'passw0rd', 'p@ssw0rd', 'p@ssword', 'qwertyui', 'qwerty123',
    'qwertyuiop', 'asdfghjk', 'abc12345', 'abcd1234', '1q2w3e4r', '1qaz2wsx', 'iloveyou', 'sunshine',
    'princess', 'football', 'baseball', 'welcome1', 'admin123', 'letmein1', 'trustno1', 'matkhau123',
]);

/** Returns an error message (Vietnamese) or null when the password is acceptable. */
export function validatePassword(password, { username, email } = {}) {
    if (!password) return 'Mật khẩu không được để trống';
    if (password.length < PASSWORD_MIN_LENGTH) return `Mật khẩu phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự`;
    if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
        return `Mật khẩu quá dài (tối đa ${PASSWORD_MAX_BYTES} byte, khoảng ${PASSWORD_MAX_BYTES} ký tự không dấu)`;
    }
    const lower = password.toLowerCase();
    if (COMMON_PASSWORDS.has(lower) || /^(.)\1*$/.test(password)) {
        return 'Mật khẩu quá phổ biến, vui lòng chọn mật khẩu khác';
    }
    const names = [username, email?.split('@')[0]].filter((s) => s && s.length >= 3);
    if (names.some((n) => lower.includes(n.toLowerCase()))) {
        return 'Mật khẩu không được chứa tên đăng nhập hoặc email';
    }
    return null;
}
