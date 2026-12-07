import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import userApi from '../../../services/userApi';
import { setAccessToken } from '../../../api/tokenStore';
import { getErrorMessage } from '../../../utils/errorMessage';
import { isValidOtpCode, normalizeOtp } from '../../../auth/mfaLogic';

// OWASP A07-9: "Xác thực hai bước" (TOTP) on the admin profile page.
// Enable: current password -> setup (secret + otpauth URL shown as text) -> code -> enable. Disable: current password + code.
// Enable/disable revoke every other session: the response carries the new access token of this session
// (the backend also replaces the HttpOnly refresh cookie), which replaces the one in memory.
const inputClass = 'w-full border border-gray-300 rounded-md px-3 py-2 text-black focus:outline-none focus:border-[#4394c4]';
const buttonClass = 'px-4 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer disabled:opacity-60';

const MfaSection = ({ notify, highlight = false }) => {
    const [enabled, setEnabled] = useState(null); // null = loading/unknown
    const [pending, setPending] = useState(null); // { secret, otpauthUrl } during setup
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [disabling, setDisabling] = useState(false);
    const [starting, setStarting] = useState(false); // asking the current password before setup
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        userApi.getMyMfaStatus()
            .then((res) => setEnabled(res?.data?.enabled === true))
            .catch(() => setEnabled(null));
    }, []);

    const reset = () => {
        setPending(null);
        setCode('');
        setPassword('');
        setDisabling(false);
        setStarting(false);
    };

    // new access token of this session after enable/disable (all other sessions were revoked)
    const adoptSession = (res) => {
        if (res?.accessToken) setAccessToken(res.accessToken);
    };

    const run = async (fn, success) => {
        setBusy(true);
        try {
            await fn();
            if (success) notify('Thành công', success, 'success');
        } catch (err) {
            notify('Thất bại', getErrorMessage(err, 'Không thể thực hiện, vui lòng thử lại'), 'error');
            setCode('');
        } finally {
            setBusy(false);
        }
    };

    const handleSetup = () => {
        if (!password) return notify('Lỗi', 'Vui lòng nhập mật khẩu hiện tại', 'error');
        return run(async () => {
            const res = await userApi.setupMyMfa(password);
            setPending(res?.data ?? null);
            setPassword('');
            setStarting(false);
            setCode('');
        });
    };

    const handleEnable = () => {
        if (!isValidOtpCode(code)) return notify('Lỗi', 'Mã xác thực gồm đúng 6 chữ số', 'error');
        return run(async () => {
            adoptSession(await userApi.enableMyMfa(normalizeOtp(code)));
            setEnabled(true);
            reset();
        }, 'Đã bật xác thực hai bước');
    };

    const handleDisable = () => {
        if (!password) return notify('Lỗi', 'Vui lòng nhập mật khẩu hiện tại', 'error');
        if (!isValidOtpCode(code)) return notify('Lỗi', 'Mã xác thực gồm đúng 6 chữ số', 'error');
        return run(async () => {
            adoptSession(await userApi.disableMyMfa(password, normalizeOtp(code)));
            setEnabled(false);
            reset();
        }, 'Đã tắt xác thực hai bước');
    };

    const codeInput = (
        <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="Mã 6 số"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ''))}
            className={inputClass}
        />
    );

    return (
        <section className={`mt-8 p-4 md:p-6 rounded-lg border text-black ${highlight && enabled === false ? 'border-red-500 bg-red-50' : 'border-gray-200 bg-gray-50'}`}>
            <h3 className="text-lg font-semibold flex items-center gap-2 mb-2">
                <ShieldCheck size={20} /> Xác thực hai bước
            </h3>
            {highlight && enabled === false && (
                <p className="text-sm text-red-600 mb-3">Tài khoản quản trị cần bật xác thực hai bước trước khi dùng các chức năng quản trị.</p>
            )}
            <p className="text-sm text-gray-600 mb-4">
                Trạng thái:{' '}
                <span className={enabled ? 'text-green-600 font-medium' : 'text-red-600 font-medium'}>
                    {enabled === null ? 'Không xác định' : enabled ? 'Đang bật' : 'Đang tắt'}
                </span>
            </p>

            {enabled === false && !pending && !starting && (
                <button onClick={() => setStarting(true)} disabled={busy} className={`${buttonClass} bg-[#4394c4] hover:bg-[#3a84b1] text-white`}>
                    Bật xác thực hai bước
                </button>
            )}

            {enabled === false && !pending && starting && (
                <div className="space-y-3 max-w-md">
                    <p className="text-sm">Nhập mật khẩu hiện tại để bắt đầu:</p>
                    <input
                        type="password"
                        autoComplete="current-password"
                        placeholder="Mật khẩu hiện tại"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={inputClass}
                    />
                    <div className="flex gap-3">
                        <button onClick={handleSetup} disabled={busy} className={`${buttonClass} bg-[#4394c4] hover:bg-[#3a84b1] text-white`}>Tiếp tục</button>
                        <button onClick={reset} disabled={busy} className={`${buttonClass} bg-gray-200 hover:bg-gray-300`}>Hủy</button>
                    </div>
                </div>
            )}

            {enabled === false && pending && (
                <div className="space-y-3">
                    <p className="text-sm">1. Mở ứng dụng Authenticator (Google Authenticator, Microsoft Authenticator...) và thêm tài khoản bằng khóa sau:</p>
                    <code className="block break-all bg-white border border-gray-300 rounded px-3 py-2 font-mono tracking-wider select-all">{pending.secret}</code>
                    <p className="text-sm">Hoặc dùng URL:</p>
                    <code className="block break-all bg-white border border-gray-300 rounded px-3 py-2 text-xs font-mono select-all">{pending.otpauthUrl}</code>
                    <p className="text-sm">2. Nhập mã 6 số ứng dụng hiển thị:</p>
                    <div className="flex gap-3 max-w-md">
                        {codeInput}
                        <button onClick={handleEnable} disabled={busy} className={`${buttonClass} bg-[#4394c4] hover:bg-[#3a84b1] text-white whitespace-nowrap`}>Xác nhận</button>
                        <button onClick={reset} disabled={busy} className={`${buttonClass} bg-gray-200 hover:bg-gray-300`}>Hủy</button>
                    </div>
                </div>
            )}

            {enabled === true && !disabling && (
                <button onClick={() => setDisabling(true)} className={`${buttonClass} bg-gray-200 hover:bg-gray-300`}>
                    Tắt xác thực hai bước
                </button>
            )}

            {enabled === true && disabling && (
                <div className="space-y-3 max-w-md">
                    <input
                        type="password"
                        autoComplete="current-password"
                        placeholder="Mật khẩu hiện tại"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={inputClass}
                    />
                    {codeInput}
                    <div className="flex gap-3">
                        <button onClick={handleDisable} disabled={busy} className={`${buttonClass} bg-red-600 hover:bg-red-500 text-white`}>Tắt</button>
                        <button onClick={reset} disabled={busy} className={`${buttonClass} bg-gray-200 hover:bg-gray-300`}>Hủy</button>
                    </div>
                </div>
            )}
        </section>
    );
};

export default MfaSection;
