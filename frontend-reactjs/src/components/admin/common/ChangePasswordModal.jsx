import { useState } from 'react';
import { X, Eye, EyeOff, Loader2 } from 'lucide-react';
import userApi from '../../../services/userApi';
import useNotification from '../../../hooks/useNotification';
import { validatePassword } from '../../../utils/passwordPolicy';

const ChangePasswordModal = ({ isOpen, onClose, userId }) => {
    const [showOldPassword, setShowOldPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const { notify, NotificationComponent } = useNotification();

    const [passwordData, setPasswordData] = useState({
        oldPassword: '',
        newPassword: '',
        confirmPassword: ''
    });

    const handleChange = (e) => {
        const { name, value } = e.target;
        setPasswordData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!passwordData.oldPassword || !passwordData.newPassword || !passwordData.confirmPassword) {
            notify("Lỗi", "Vui lòng điền đầy đủ các thông tin.", "error");
            return;
        }
        if (passwordData.newPassword !== passwordData.confirmPassword) {
            notify("Lỗi", "Mật khẩu mới và xác nhận mật khẩu không khớp.", "error");
            return;
        }
        // OWASP A07-3: same policy as the server (length, not composition)
        const passwordError = validatePassword(passwordData.newPassword);
        if (passwordError) {
            notify("Lỗi", passwordError, 'error');
            return;
        }

        try {
            setLoading(true);
            await userApi.changeMyPassword({
                oldPassword: passwordData.oldPassword,
                newPassword: passwordData.newPassword
            });

            await notify("Thành công", "Thay đổi mật khẩu thành công", "success");
            onClose();
            // OWASP A07-5: the backend revoked every session (refresh cookie + access tokens): log in again
            localStorage.clear();
            window.location.assign('/login');
        } catch (error) {
            const errorMessage = error.response?.data?.message || "Mật khẩu cũ không chính xác hoặc đã có lỗi xảy ra";
            if (errorMessage === "Old password is incorrect") {
                notify("Thất bại", "Mật khẩu cũ không chính xác", "error");
            } else {
                const status = error.response?.status;
                notify("Thất bại", status === 429 ? "Bạn đã thử quá nhiều lần, vui lòng thử lại sau"
                    : status === 400 && error.response?.data?.message ? error.response.data.message
                    : "Lỗi khi thay đổi mật khẩu", "error");
            }
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop with blur */}
            <div
                className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
                onClick={onClose}
            />

            {/* Modal Content */}
            <div className="relative z-10 w-full max-w-md bg-white text-gray-900 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] p-6 border border-gray-100 animate-in zoom-in-95 duration-200">
                {/* Close Button */}
                <button
                    className="absolute top-5 right-5 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                    onClick={onClose}
                >
                    <X size={20} />
                </button>

                {/* Header */}
                <h2 className="text-lg md:text-lg font-semibold mb-4 md:mb-6 text-gray-800">Thay đổi mật khẩu</h2>

                <form className="space-y-5" onSubmit={handleSubmit}>
                    {/* Old Password */}
                    <div>
                        <label className="block text-[12px] font-semibold text-gray-700 mb-1.5 uppercase tracking-wide">Mật khẩu hiện tại</label>
                        <div className="relative">
                            <input
                                type={showOldPassword ? "text" : "password"}
                                name="oldPassword"
                                value={passwordData.oldPassword}
                                onChange={handleChange}
                                placeholder="Nhập mật khẩu hiện tại"
                                className="w-full bg-white border border-gray-200 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all pr-12 text-sm text-gray-900 placeholder-gray-400"
                            />
                            <button
                                type="button"
                                onClick={() => setShowOldPassword(!showOldPassword)}
                                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                            >
                                {showOldPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    {/* New Password */}
                    <div>
                        <label className="block text-[12px] font-semibold text-gray-700 mb-1.5 uppercase tracking-wide">Mật khẩu mới</label>
                        <div className="relative">
                            <input
                                type={showNewPassword ? "text" : "password"}
                                name="newPassword"
                                value={passwordData.newPassword}
                                onChange={handleChange}
                                placeholder="Nhập mật khẩu mới"
                                className="w-full bg-white border border-gray-200 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all pr-12 text-sm text-gray-900 placeholder-gray-400"
                            />
                            <button
                                type="button"
                                onClick={() => setShowNewPassword(!showNewPassword)}
                                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                            >
                                {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    {/* Confirm New Password */}
                    <div>
                        <label className="block text-[12px] font-semibold text-gray-700 mb-1.5 uppercase tracking-wide">Xác nhận mật khẩu mới</label>
                        <div className="relative">
                            <input
                                type={showConfirmPassword ? "text" : "password"}
                                name="confirmPassword"
                                value={passwordData.confirmPassword}
                                onChange={handleChange}
                                placeholder="Nhập lại mật khẩu mới"
                                className="w-full bg-white border border-gray-200 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all pr-12 text-sm text-gray-900 placeholder-gray-400"
                            />
                            <button
                                type="button"
                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                            >
                                {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        disabled={loading}
                        className="mt-6 w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-4 rounded-lg transition-all transform active:scale-[0.98] shadow-md hover:shadow-lg cursor-pointer flex items-center justify-center gap-2"
                    >
                        {loading && <Loader2 size={18} className="animate-spin" />}
                        Thay đổi mật khẩu
                    </button>
                </form>

                {NotificationComponent}
            </div>
        </div>
    );
};

export default ChangePasswordModal;
