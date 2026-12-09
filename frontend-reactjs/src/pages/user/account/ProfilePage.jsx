import { useState, useEffect, useRef } from 'react';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import { Camera, Loader2, Calendar, User } from 'lucide-react';
import userApi from '../../../services/userApi';
import defaultAvatar from '../../../assets/default_avatar.jpg';
import useConfirm from '../../../hooks/useConfirm';
import useNotification from '../../../hooks/useNotification';
import ChangePasswordModal from '../../../components/user/common/ChangePasswordModal';
import { applyServerUser } from '../../../auth/session';
import { getSession } from '../../../auth/sessionStore';
import { getErrorMessage } from '../../../utils/errorMessage';
import { AVATAR_ACCEPT, avatarFileError } from '../../../utils/avatarFile';

const ProfilePage = () => {
    const [activeTab, setActiveTab] = useState('account');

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
            notify("Thất bại", getErrorMessage(err, "Không thể cập nhật ảnh đại diện. Vui lòng thử lại"), "error");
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

            // Map data to match API backend (phoneNumber instead of phone)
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

    const handleSaveU22 = async () => {
        await notify("Thông báo", "Chức năng sẽ sớm ra mắt", "info");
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

    const tabs = [
        { id: 'account', label: 'Tài khoản của tôi' },
        { id: 'u22', label: 'Thông tin thẻ thành viên U22' },
        { id: 'points', label: 'Lịch sử điểm thưởng' },
    ];

    const inputClass = "w-full bg-[#0d141c] border border-gray-800 rounded-md py-3 px-4 text-white focus:outline-none focus:border-gray-600 transition-colors placeholder-gray-600";
    const readOnlyInputClass = "w-full bg-[#1a222c] border border-gray-800 rounded-md py-3 px-4 text-gray-500 cursor-not-allowed focus:outline-none cursor-not-allowed";
    const labelClass = "block text-sm font-medium text-white mb-2";

    const renderTabContent = () => {
        switch (activeTab) {
            case 'account':
                return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 animate-fadeIn">
                        {/* Username - View Only */}
                        <div>
                            <label className={labelClass}>Tên đăng nhập</label>
                            <input
                                type="text"
                                value={formData.username || 'Tên đăng nhập'}
                                className={readOnlyInputClass}
                                readOnly
                            />
                        </div>

                        {/* Password - View Only */}
                        <div>
                            <label className={labelClass}>Mật khẩu</label>
                            <input
                                type="password"
                                value="********"
                                className={readOnlyInputClass}
                                readOnly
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
                                <div className={`w-full bg-[#0d141c] border border-gray-800 rounded-md ${formData.verified ? 'py-3' : 'py-2'} px-4 text-white focus:outline-none focus:border-gray-600 transition-colors placeholder-gray-600 flex items-center justify-between`}>
                                    <div className="flex items-center gap-2.5">
                                        <div className={`w-3 h-3 rounded-full ${formData.verified ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]' : 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.6)]'}`}></div>
                                        <span className={`text-md font-medium ${formData.verified ? 'text-green-500' : 'text-red-500'}`}>
                                            {formData.verified ? 'Đã xác thực' : 'Chưa xác thực'}
                                        </span>
                                    </div>
                                    {!formData.verified && (
                                        <button
                                            onClick={handleRequestVerification}
                                            disabled={loading || isError}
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
                );
            case 'u22':
                return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 animate-fadeIn">
                        {/* Username - View Only */}
                        <div>
                            <label className={labelClass}>Tên đăng nhập</label>
                            <input
                                type="text"
                                value={formData.username || 'Tên đăng nhập'}
                                className={readOnlyInputClass}
                                readOnly
                            />
                        </div>

                        {/* Password - View Only */}
                        <div>
                            <label className={labelClass}>Mật khẩu</label>
                            <input
                                type="password"
                                value="********"
                                className={readOnlyInputClass}
                                readOnly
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

                        {/* Full Name - Editable */}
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

                        {/* Birth - Editable */}
                        <div>
                            <label className={labelClass}>Ngày sinh <span className="text-red-500">*</span></label>
                            <div className="relative">
                                <input
                                    type="text"
                                    name="birth"
                                    placeholder="dd/mm/yyyy"
                                    className={`${inputClass} pr-10`}
                                />
                                <Calendar className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 pointer-events-none" />
                            </div>
                        </div>

                        {/* Sex - Editable */}
                        <div>
                            <label className={labelClass}>Giới tính</label>
                            <select
                                name="sex"
                                className={`${inputClass} cursor-pointer appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%236b7280%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-[length:12px] bg-[right_1rem_center] bg-no-repeat`}
                            >
                                <option value="" className="bg-[#0d141c]">Chọn giới tính</option>
                                <option value="Nam" className="bg-[#0d141c]">Nam</option>
                                <option value="Nữ" className="bg-[#0d141c]">Nữ</option>
                            </select>
                        </div>

                        {/* Student Id - Editable */}
                        <div>
                            <label className={labelClass}>Mã sinh viên <span className="text-red-500">*</span></label>
                            <input
                                type="text"
                                name="studentId"
                                placeholder="Nhập mã sinh viên của bạn"
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className={labelClass}>Xác thực Gmail</label>
                            <div className={`w-full bg-[#0d141c] border border-gray-800 rounded-md ${formData.verified ? 'py-3' : 'py-2'} px-4 text-white focus:outline-none focus:border-gray-600 transition-colors placeholder-gray-600 flex items-center justify-between`}>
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
                );
            case 'points':
                return <div className="text-center py-10 text-gray-400">Chức năng này sẽ sớm ra mắt!</div>;
            default:
                return null;
        }
    };

    return (
        <div className="min-h-screen bg-[#060b11] text-white flex flex-col font-sans">
            <HeaderClient />

            <main className="max-w-5xl mx-auto w-full px-4 pt-6 pb-10 flex-grow">
                <div className="flex items-center justify-center gap-3 mb-3 md:mb-5">
                    <User className="w-7 h-7 text-[#f34444]" />
                    <h1 className="text-[20px] md:text-[24px] font-bold">Thông tin cá nhân</h1>
                </div>

                <div className="flex justify-center mb-6 md:mb-10">
                    <div className="relative group">
                        {/* Container avatar */}
                        <div className="w-30 h-30 md:w-45 md:h-45 rounded-full overflow-hidden border-2 border-gray-800 bg-[#0d141c] flex items-center justify-center shadow-inner relative">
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
                            className="absolute bottom-0 right-4 p-[7px] bg-[#f34444] rounded-full text-white shadow-lg cursor-pointer hover:bg-[#d63a3a] transition-colors"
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

                {/* Navigation Tabs */}
                <div className="flex flex-wrap justify-center gap-3 mb-6 md:mb-10">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`px-5 py-2 rounded-full text-sm font-medium transition-all duration-300 cursor-pointer ${activeTab === tab.id
                                ? 'bg-[#f34444] text-white shadow-lg'
                                : 'bg-[#0d141c] border border-gray-800 text-gray-300 hover:border-gray-600 hover:bg-gray-800'
                                }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Form Container */}
                <div className="max-w-4xl mx-auto">
                    {renderTabContent()}

                    {/* Action Buttons */}
                    {activeTab === 'account' && (
                        <div className="flex justify-end items-center gap-4 mt-6 md:mt-10">
                            <button
                                onClick={() => setIsPasswordModalOpen(true)}
                                className="px-6 py-2 text-sm font-medium border border-gray-700 rounded-md hover:bg-gray-800 transition-colors cursor-pointer"
                                disabled={loading || isError}
                            >
                                Đổi mật khẩu
                            </button>
                            <button
                                onClick={handleSaveInfo}
                                disabled={loading || isError}
                                className="px-8 py-2 text-sm font-medium bg-[#f34444] rounded-md hover:bg-[#d63a3a] transition-colors cursor-pointer flex items-center gap-2"
                            >
                                Lưu thông tin
                            </button>
                        </div>
                    )}

                    {activeTab === 'u22' && (
                        <div className="flex justify-end items-center gap-4 mt-6 md:mt-10">
                            <button
                                onClick={handleSaveU22}
                                disabled={loading || isError}
                                className="px-8 py-2 text-sm font-medium bg-[#f34444] rounded-md hover:bg-[#d63a3a] transition-colors cursor-pointer flex items-center gap-2"
                            >
                                Xác nhận
                            </button>
                        </div>
                    )}
                </div>
            </main>

            <Footer />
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