import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import { ChevronLeft, Menu, RotateCw, Search, Users, Save } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import { UserRole, UserRoleLabels, UserStatus, UserStatusLabels } from '../../../enums/userEnum';
import userApi from '../../../services/userApi';
import defaultAvatar from '../../../assets/default_avatar.jpg';
import SelectInput from '../../../components/admin/input/SelectInput';
import useNotification from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';
import { AVATAR_ACCEPT, avatarFileError } from '../../../utils/avatarFile';
import { getErrorMessage } from '../../../utils/errorMessage';

export default function UserInformation() {
    const breadcrumbPaths = ["Quản lí người dùng", "Danh sách người dùng", "Chi tiết người dùng"];

    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });
    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    // --- State Management ---
    const { id } = useParams();
    const [loading, setLoading] = useState(false);
    const [isError, setIsError] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const { notify, NotificationComponent } = useNotification();
    const { confirm, ConfirmComponent } = useConfirm();

    // User data state
    const [user, setUser] = useState({
        username: "",
        fullName: "",
        email: "",
        phoneNumber: "",
        address: "",
        role: UserRole.USER,
        verified: UserStatus.UNVERIFIED,
        avatar: null
    });

    const [selectedFile, setSelectedFile] = useState(null);
    const [previewUrl, setPreviewUrl] = useState(null);

    const fetchUserDetail = async () => {
        setLoading(true);
        try {
            const response = await userApi.getById(id);
            if (response && response.data) {
                setUser(response.data);
            }
            setIsError(false);
        } catch (error) {
            console.error("Failed to fetch user detail:", error);
            notify('Lỗi', 'Không thể lấy thông tin người dùng', 'error');
            setIsError(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (id) {
            fetchUserDetail();
        }
    }, [id]);

    const handleUpdate = async () => {
        setLoading(true);
        try {
            const userData = {
                fullName: user.fullName,
                email: user.email,
                phoneNumber: user.phoneNumber,
                address: user.address,
                role: user.role
            };

            const confirmed = await confirm('Xác nhận', 'Bạn có chắc chắn muốn cập nhật thông tin người dùng này?', 'info');
            if (!confirmed) return;

            const response = await userApi.updateProfile(id, userData);
            if (response) {
                await notify('Thành công!', 'Cập nhật thông tin người dùng thành công', 'success');
                await fetchUserDetail();
            }
        } catch (error) {
            console.error("Failed to update user profile:", error);
            await notify('Lỗi!', 'Có lỗi xảy ra khi cập nhật thông tin', 'error');
        } finally {
            setLoading(false);
        }
    };

    const fileInputRef = useRef(null);

    const handleAvatarClick = () => {
        fileInputRef.current?.click();
    };

    const handleAvatarChange = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const fileError = avatarFileError(file);
        if (fileError) {
            notify('Lỗi!', fileError, 'error');
            e.target.value = '';
            return;
        }

        setSelectedFile(file);
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
    };

    const handleConfirmAvatar = async () => {
        if (!selectedFile) return;

        const confirmed = await confirm('Xác nhận', 'Bạn có chắc chắn muốn cập nhật ảnh đại diện này?', 'info');
        if (!confirmed) return;

        setLoading(true);
        try {
            const response = await userApi.updateAvatar(id, selectedFile);
            if (response) {
                await notify('Thành công!', 'Cập nhật ảnh đại diện thành công', 'success');
                if (previewUrl) URL.revokeObjectURL(previewUrl);
                setPreviewUrl(null);
                setSelectedFile(null);
                await fetchUserDetail();
            }
        } catch (error) {
            console.error("Failed to update avatar:", error);
            await notify('Lỗi!', getErrorMessage(error, 'Có lỗi xảy ra khi cập nhật ảnh đại diện'), 'error');
        } finally {
            setLoading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleCancelAvatar = () => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    // Cleanup object URL on unmount
    useEffect(() => {
        return () => {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    return (
        <div className="flex flex-col min-h-screen">
            {NotificationComponent}
            {ConfirmComponent}

            <div className="w-full sticky top-0 z-60">
                <HeaderAdmin username="Hong Quan" />
            </div>

            <div className="flex flex-1 relative overflow-hidden bg-[#f2f2f3]">
                {/* Mobile Overlay */}
                {isSidebarOpen && (
                    <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setIsSidebarOpen(false)} />
                )}

                {/* Sidebar */}
                <aside className={`
                        bg-[#031428] text-white transition-all duration-300 ease-in-out 
                        ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'} 
                        fixed md:relative z-50 overflow-y-auto flex-none
                    `}>
                    <div className="w-64 h-full"><Sidebar /></div>
                </aside>

                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">
                    {/* Navigation Bar */}
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={Users} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2">
                        {/* Action Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-100 bg-white">
                            <CustomButton
                                title="Quay lại"
                                icon={ChevronLeft}
                                bgColor="bg-white"
                                hoverColor="hover:bg-gray-200"
                                textColor={"black"}
                                onClick={() => navigate("/admin/users/list", {
                                    state: {
                                        restorePage: location.state?.restorePage,
                                        fromFullName: location.state?.fromFullName,
                                        fromEmail: location.state?.fromEmail,
                                        fromPhone: location.state?.fromPhone,
                                        fromFullNameInput: location.state?.fromFullNameInput,
                                        fromEmailInput: location.state?.fromEmailInput,
                                        fromPhoneInput: location.state?.fromPhoneInput
                                    }
                                })}
                                disabled={loading}
                            />
                            <CustomButton
                                title="Cập nhật"
                                icon={Save}
                                bgColor="bg-[#4394C4]"
                                hoverColor="hover:bg-[#367da8]"
                                textColor={"white"}
                                disabled={loading || isError}
                                onClick={handleUpdate}
                            />
                        </div>

                        {/* Main Content: User Information */}
                        <div className="flex-1 flex flex-col overflow-y-auto py-3 max-w-4xl">
                            <div className="space-y-4">
                                {/* User Name */}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700">
                                        <span className="text-red-500 mr-1">*</span>Tên đăng nhập
                                    </label>
                                    <input
                                        placeholder="Tên đăng nhập"
                                        type="text"
                                        value={user.username || ""}
                                        disabled
                                        className="w-full px-3 py-1.5 border border-gray-200 rounded-md shadow-sm text-sm bg-gray-50 text-gray-400 cursor-not-allowed"
                                    />
                                </div>

                                {/* Full Name */}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700">
                                        Họ tên
                                    </label>
                                    <input
                                        type="text"
                                        value={user.fullName || ""}
                                        onChange={(e) => setUser({ ...user, fullName: e.target.value })}
                                        placeholder="Nhập họ tên"
                                        className="w-full px-3 py-1.5 border border-gray-200 rounded-md shadow-sm text-sm focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 bg-white"
                                    />
                                </div>

                                {/* Email */}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700">
                                        <span className="text-red-500 mr-1">*</span>Email
                                    </label>
                                    <input
                                        placeholder="Email"
                                        type="email"
                                        value={user.email || ""}
                                        disabled
                                        className="w-full px-3 py-1.5 border border-gray-200 rounded-md shadow-sm text-sm bg-gray-50 text-gray-400 cursor-not-allowed"
                                    />
                                </div>

                                {/* Phone Number */}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700">
                                        <span className="text-red-500 mr-1">*</span>Số điện thoại
                                    </label>
                                    <input
                                        placeholder="Số điện thoại"
                                        type="text"
                                        value={user.phoneNumber || ""}
                                        disabled
                                        className="w-full px-3 py-1.5 border border-gray-200 rounded-md shadow-sm text-sm bg-gray-50 text-gray-400 cursor-not-allowed"
                                    />
                                </div>

                                {/* Role */}
                                <div className="space-y-1.5">
                                    <SelectInput
                                        title="Quyền"
                                        required={true}
                                        isSelect={!loading}
                                        options={Object.values(UserRole).map(roleVal => UserRoleLabels[roleVal])}
                                        value={[UserRoleLabels[user.role]]}
                                        onSelect={(label) => {
                                            const roleVal = Object.keys(UserRoleLabels).find(key => UserRoleLabels[key] === label);
                                            setUser({ ...user, role: roleVal });
                                        }}
                                        onRemove={() => { }}
                                        placeholder="Chọn quyền"
                                    />
                                </div>

                                {/* Address */}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700">
                                        Địa chỉ
                                    </label>
                                    <input
                                        type="text"
                                        value={user.address || ""}
                                        onChange={(e) => setUser({ ...user, address: e.target.value })}
                                        placeholder="Nhập địa chỉ"
                                        className="w-full px-3 py-1.5 border border-gray-200 rounded-md shadow-sm text-sm focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 bg-white"
                                    />
                                </div>

                                {/* Email Verification Status */}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700">
                                        Xác thực Email
                                    </label>
                                    <div className="flex items-center">
                                        <span className={`px-2.5 py-1 border rounded text-xs font-medium ${user.verified === UserStatus.VERIFIED
                                            ? "bg-green-50 text-green-600 border-green-200"
                                            : "bg-orange-50 text-orange-600 border-orange-200"
                                            }`}>
                                            {UserStatusLabels[user.verified]}
                                        </span>
                                    </div>
                                </div>

                                {/* Avatar Section */}
                                <div className="pt-4 flex flex-col items-start gap-4">
                                    <div className="w-40 h-40 rounded-full bg-gray-200 flex items-center justify-center border-2 border-white shadow-sm overflow-hidden relative">
                                        {loading && (
                                            <div className="absolute inset-0 bg-black/20 flex items-center justify-center z-10">
                                                <RotateCw className="animate-spin text-white" size={32} />
                                            </div>
                                        )}
                                        <img
                                            src={previewUrl || user.avatar || defaultAvatar}
                                            alt="Avatar"
                                            className="w-full h-full object-cover"
                                        />
                                    </div>

                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        className="hidden"
                                        accept={AVATAR_ACCEPT}
                                        onChange={handleAvatarChange}
                                    />

                                    {selectedFile ? (
                                        <div className="flex gap-2">
                                            <button
                                                className="cursor-pointer px-4 py-2 bg-green-600 text-white text-sm font-medium rounded hover:bg-green-700 transition-colors shadow-sm"
                                                disabled={loading}
                                                onClick={handleConfirmAvatar}
                                            >
                                                Xác nhận
                                            </button>
                                            <button
                                                className="cursor-pointer px-4 py-2 bg-gray-500 text-white text-sm font-medium rounded hover:bg-gray-600 transition-colors shadow-sm"
                                                disabled={loading}
                                                onClick={handleCancelAvatar}
                                            >
                                                Hủy
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            className="cursor-pointer px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded hover:bg-blue-700 transition-colors shadow-s"
                                            disabled={loading}
                                            onClick={handleAvatarClick}
                                        >
                                            Thay đổi ảnh đại diện
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
