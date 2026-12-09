import { useState, useEffect, useRef } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import userApi from '../../../services/userApi';
import defaultAvatar from '../../../assets/default_avatar.jpg';
import useConfirm from '../../../hooks/useConfirm';
import useNotification from '../../../hooks/useNotification';
import ChangePasswordModal from '../../../components/admin/common/ChangePasswordModal';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import { useNavigate, useLocation } from 'react-router-dom';
import MfaSection from '../../../components/admin/common/MfaSection';
import { cameFromMfaRedirect } from '../../../auth/mfaLogic';
import { ERROR_CODE_MESSAGES } from '../../../utils/errorMessage';
import { applyServerUser } from '../../../auth/session';
import { getSession } from '../../../auth/sessionStore';
import { getErrorMessage } from '../../../utils/errorMessage';
import { AVATAR_ACCEPT, avatarFileError } from '../../../utils/avatarFile';

const ProfilePage = () => {
    const [formData, setFormData] = useState({
        fullName: '',
        phone: '',
        address: '',
        username: '',
        email: '',
        avatar: null,
        birth: '',
        sex: '',
        studentId: '',
        verified: false
    });

    const [loading, setLoading] = useState(true);
    const [isError, setIsError] = useState(false);
    const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
    // OWASP A07-8: email đang lưu trên server; đổi email phải kèm mật khẩu hiện tại
    const [originalEmail, setOriginalEmail] = useState('');
    const [currentPassword, setCurrentPassword] = useState('');
    const emailChanged = formData.email.trim().toLowerCase() !== originalEmail.trim().toLowerCase();
    const fileInputRef = useRef(null);
    const { confirm, ConfirmComponent } = useConfirm();
    const { notify, NotificationComponent } = useNotification();
    const navigate = useNavigate();
    const location = useLocation();
    // OWASP A07-9: opened by the 403 MFA_SETUP_REQUIRED redirect (axiosClient)
    const mfaRequired = cameFromMfaRedirect(location.search);
    const notifiedMfa = useRef(false);
    useEffect(() => {
        if (mfaRequired && !notifiedMfa.current) {
            notifiedMfa.current = true;
            notify('Xác thực hai bước', ERROR_CODE_MESSAGES.MFA_SETUP_REQUIRED, 'info');
        }
    }, [mfaRequired, notify]);

    // Get data user 
    useEffect(() => {
        const fetchUserProfile = async () => {
            const userId = localStorage.getItem('userId');
            if (!userId) {
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                const response = await userApi.getMyProfile();
                const userData = response.data;

                setFormData({
                    fullName: userData.fullName || '',
                    phone: userData.phoneNumber || '',
                    address: userData.address || '',
                    username: userData.username || '',
                    email: userData.email || '',
                    avatar: userData.avatar,
                    birth: userData.birth || '',
                    sex: userData.sex || '',
                    studentId: userData.studentId || '',
                    verified: userData.verified || false
                });
                setOriginalEmail(userData.email || '');
                setIsError(false);
            } catch (err) {
                console.error("Lỗi khi lấy thông tin người dùng:", err);
                notify("Lỗi", "Lỗi khi lấy thông tin người dùng", "error");
                setIsError(true);
            } finally {
                setLoading(false);
            }
        };

        fetchUserProfile();
    }, []);

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
    };

    // Handle update Avatar
    const handleEditAvatar = () => {
        fileInputRef.current.click();
    };

    const handleFileChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        e.target.value = '';

        const fileError = avatarFileError(file);
        if (fileError) {
            notify("Thất bại", fileError, "error");
            return;
        }

        // Confirm update avatar
        const isConfirmed = await confirm(
            "Xác nhận cập nhật",
            "Bạn có chắc chắn muốn thay đổi ảnh đại diện này không?",
            "info"
        );

        if (!isConfirmed) return;

        try {
            setLoading(true);
            await userApi.updateMyAvatar(file);

            const profileRes = await userApi.getMyProfile();
            setFormData(prev => ({
                ...prev,
                avatar: profileRes.data.avatar
            }));

            notify("Thành công", "Cập nhật ảnh đại diện thành công", "success");
        } catch (err) {
            console.error("Error when updating avatar:", err);
            notify("Thất bại", getErrorMessage(err, "Không thể cập nhật ảnh đại diện. Vui lòng thử lại."), "error");
        } finally {
            setLoading(false);
        }
    };

    // Handle save info
    const handleSaveInfo = async () => {
        if (!formData.phone || !formData.email) {
            notify("Lỗi", "Số điện thoại và Email không được để trống.", "error");
            return;
        }
        if (!formData.email.endsWith('@gmail.com')) {
            notify('Lỗi đăng ký', 'Email phải có đuôi @gmail.com');
            return;
        }
        const phoneRegex = /^0\d{9}$/;
        if (!phoneRegex.test(formData.phone)) {
            notify('Lỗi đăng ký', 'Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0');
            return;
        }
        if (emailChanged && !currentPassword) {
            notify('Lỗi', 'Vui lòng nhập mật khẩu hiện tại để đổi email.', 'error');
            return;
        }

        const isConfirmed = await confirm(
            "Xác nhận cập nhật",
            "Bạn có chắc chắn muốn thay đổi thông tin này không?",
            "info"
        );

        if (!isConfirmed) return;

        try {
            setLoading(true);

            const updateData = {
                fullName: formData.fullName,
                phoneNumber: formData.phone,
                address: formData.address,
                email: formData.email,
                ...(emailChanged ? { currentPassword } : {})
            };

            await userApi.updateMyProfile(updateData);
            if (emailChanged) {
                // server đặt lại trạng thái xác thực khi đổi email
                setOriginalEmail(formData.email);
                setFormData(prev => ({ ...prev, verified: false }));
            }
            setCurrentPassword('');
            // header name: update the in-memory session (display info; role unchanged, still from the server)
            applyServerUser({ ...getSession().user, fullName: formData.fullName });

            notify("Thành công", "Cập nhật thông tin cá nhân thành công", "success");
        } catch (err) {
            // OWASP A10-14: known backend messages are translated by getErrorMessage; raw server data is never shown
            notify("Thất bại", getErrorMessage(err, "Không thể cập nhật thông tin. Vui lòng thử lại"), "error");
        } finally {
            setLoading(false);
        }
    };

    const handleRequestVerification = async () => {
        try {
            setLoading(true);
            const userId = localStorage.getItem('userId');
            if (!userId) {
                return;
            }

            await userApi.requestMyVerification();
            notify("Thành công", "Yêu cầu xác thực thành công", "success");
        } catch (err) {
            notify("Thất bại", getErrorMessage(err, "Không thể yêu cầu xác thực. Vui lòng thử lại"), "error");
        } finally {
            setLoading(false);
        }
    };

    const inputClass = "w-full px-3 py-3 border border-gray-200 rounded-md text-sm transition-all duration-200 shadow-sm outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 bg-white text-gray-700 placeholder:text-gray-300";
    const readOnlyInputClass = "w-full px-3 py-3 border border-gray-200 rounded-md text-sm transition-all duration-200 shadow-sm outline-none bg-white text-gray-700 cursor-not-allowed";
    const labelClass = "block text-sm font-medium text-gray-700 mb-2";

    return (
        <div className="min-h-screen bg-[#ffffff] text-white flex flex-col font-sans">
            <div className="w-full sticky top-0 z-60">
                <HeaderAdmin username="Hong Quan" />
            </div>

            <main className="max-w-5xl mx-auto w-full px-4 pt-6 md:pt-10 pb-10 flex-grow">
                <div className="flex justify-center mb-6 md:mb-8">
                    <div className="relative group">
                        {/* Container avatar */}
                        <div className="w-30 h-30 md:w-45 md:h-45 rounded-full overflow-hidden border-3 border-gray-300 flex items-center justify-center shadow-inner relative">
                            {loading ? (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/20 backdrop-blur-sm">
                                    <Loader2 className="w-8 h-8 md:w-12 md:h-12 text-[#f34444] animate-spin" />
                                </div>
                            ) : null}
                            <img
                                src={formData.avatar || defaultAvatar}
                                alt="Avatar"
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                    e.target.src = defaultAvatar;
                                }}
                            />
                        </div>

                        {/* Button Edit Avatar*/}
                        <button
                            onClick={handleEditAvatar}
                            className="absolute bottom-0 right-4 p-[7px] bg-blue-500 rounded-full text-white shadow-lg cursor-pointer hover:bg-blue-600 transition-colors"
                            title="Chỉnh sửa ảnh đại diện"
                            disabled={loading}
                        >
                            {/* Lucide Icon camera */}
                            <Camera className="w-4 h-4 md:w-5 md:h-5" />
                        </button>

                        {/* Hidden File Input */}
                        <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleFileChange}
                            accept={AVATAR_ACCEPT}
                            className="hidden"
                        />
                    </div>
                </div>

                {/* Form Container */}
                <div className="max-w-4xl mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 animate-fadeIn bg-gray-200 p-6 rounded-lg">
                        {/* Username - View Only */}
                        <div>
                            <label className={labelClass}>Tên đăng nhập</label>
                            <input
                                type="text"
                                value={formData.username || 'Tên đăng nhập'}
                                className={readOnlyInputClass}
                                readOnly // Read only
                            />
                        </div>

                        {/* Password - View Only */}
                        <div>
                            <label className={labelClass}>Mật khẩu</label>
                            <input
                                type="password"
                                value="********"
                                className={readOnlyInputClass}
                                readOnly // Read only
                            />
                        </div>

                        {/* Phone - Editable */}
                        <div>
                            <label className={labelClass}>Số điện thoại <span className="text-red-500">*</span></label>
                            <input
                                type="text"
                                name="phone"
                                placeholder="Nhập số điện thoại của bạn"
                                value={formData.phone}
                                onChange={handleInputChange}
                                className={inputClass}
                            />
                        </div>

                        {/* Email - Editable */}
                        <div>
                            <label className={labelClass}>Email <span className="text-red-500">*</span></label>
                            <input
                                type="email"
                                name="email"
                                placeholder="Nhập email của bạn"
                                value={formData.email}
                                onChange={handleInputChange}
                                className={inputClass}
                            />
                        </div>

                        {/* OWASP A07-8: đổi email phải nhập mật khẩu hiện tại */}
                        {emailChanged && (
                            <div>
                                <label className={labelClass}>Mật khẩu hiện tại <span className="text-red-500">*</span></label>
                                <input
                                    type="password"
                                    name="currentPassword"
                                    autoComplete="current-password"
                                    placeholder="Nhập mật khẩu hiện tại để đổi email"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    className={inputClass}
                                />
                            </div>
                        )}

                        {/* Full Name & Gmail Verification */}
                        <div className="space-y-6">
                            <div>
                                <label className={labelClass}>Họ và tên</label>
                                <input
                                    type="text"
                                    name="fullName"
                                    placeholder="Nhập họ và tên của bạn"
                                    value={formData.fullName}
                                    onChange={handleInputChange}
                                    className={inputClass}
                                />
                            </div>

                            <div>
                                <label className={labelClass}>Xác thực Gmail</label>
                                <div className={`w-full border border-gray-200 rounded-md shadow-sm outline-none bg-white ${formData.verified ? 'py-3' : 'py-2'} px-4 text-white focus:outline-none focus:border-gray-600 transition-colors placeholder-gray-600 flex items-center justify-between`}>
                                    <div className="flex items-center gap-2.5">
                                        <div className={`w-3 h-3 rounded-full ${formData.verified ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]' : 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.6)]'}`}></div>
                                        <span className={`text-md font-medium ${formData.verified ? 'text-green-500' : 'text-red-500'}`}>
                                            {formData.verified ? 'Đã xác thực' : 'Chưa xác thực'}
                                        </span>
                                    </div>
                                    {!formData.verified && (
                                        <button
                                            onClick={handleRequestVerification}
                                            disabled={loading}
                                            className="text-sm cursor-pointer font-semibold bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded transition-colors flex items-center gap-1.5 shadow-md"
                                        >
                                            Xác thực
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Address - Editable */}
                        <div>
                            <label className={labelClass}>Địa chỉ</label>
                            <input
                                type="text"
                                name="address"
                                placeholder="Nhập địa chỉ của bạn"
                                value={formData.address}
                                onChange={handleInputChange}
                                className={inputClass}
                            />
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex justify-end items-center gap-4 mt-4 md:mt-6">
                        <button
                            onClick={() => setIsPasswordModalOpen(true)}
                            className="px-6 py-2 text-sm font-medium border border-gray-200 rounded-md bg-gray-200 hover:bg-gray-300 transition-colors cursor-pointer text-black"
                            disabled={loading || isError}
                        >
                            Đổi mật khẩu
                        </button>
                        <button
                            onClick={handleSaveInfo}
                            disabled={loading || isError}
                            className="px-8 py-2 text-sm font-medium bg-[#4394c4] rounded-md hover:bg-[#3a84b1] transition-colors cursor-pointer flex items-center gap-2"
                        >
                            Lưu
                        </button>
                        <button
                            onClick={() => navigate('/admin/movies/list')}
                            className="px-6 py-2 text-sm font-medium border border-gray-200 rounded-md bg-red-600 hover:bg-red-500 transition-colors cursor-pointer text-white"
                            disabled={loading}
                        >
                            Thoát
                        </button>
                    </div>
                    <MfaSection notify={notify} highlight={mfaRequired} />
                </div>
            </main>

            {ConfirmComponent}
            {NotificationComponent}

            {/* Change Password Modal */}
            <ChangePasswordModal
                isOpen={isPasswordModalOpen}
                onClose={() => setIsPasswordModalOpen(false)}
                userId={localStorage.getItem('userId')}
            />
        </div>
    );
};

export default ProfilePage;