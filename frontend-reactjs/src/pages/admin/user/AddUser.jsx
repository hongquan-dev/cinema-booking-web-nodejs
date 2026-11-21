import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import { ChevronLeft, Plus, Menu, Users, Eye, EyeOff, Info } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import authApi from '../../../services/authApi';
import useNotification from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';

export default function AddUser() {
    const breadcrumbPaths = ["Quản lí người dùng", "Thêm tài khoản"];

    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });
    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    // --- State Management ---
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const { notify, NotificationComponent } = useNotification();
    const { confirm, ConfirmComponent } = useConfirm();

    const [user, setUser] = useState({
        username: "",
        email: "",
        phoneNumber: "",
        password: "",
        confirmPassword: ""
    });

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const handleSubmit = async () => {
        if (!user.username.trim()) {
            notify('Lỗi!', 'Tên đăng nhập không được để trống', 'error');
            return;
        }
        if (!user.email.trim()) {
            notify('Lỗi!', 'Email không được để trống', 'error');
            return;
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(user.email)) {
            notify('Lỗi!', 'Email không hợp lệ', 'error');
            return;
        }
        if (!user.phoneNumber.trim()) {
            notify('Lỗi!', 'Số điện thoại không được để trống', 'error');
            return;
        }
        const phoneRegex = /^\d{1,10}$/;
        if (!phoneRegex.test(user.phoneNumber)) {
            notify('Lỗi!', 'Số điện thoại phải là số và tối đa 10 số', 'error');
            return;
        }
        if (!user.password) {
            notify('Lỗi!', 'Mật khẩu không được để trống', 'error');
            return;
        }
        if (user.password.length < 8) {
            notify('Lỗi đăng ký', 'Mật khẩu phải có ít nhất 8 ký tự');
            return;
        }
        if (!/^[A-Z]/.test(user.password)) {
            notify('Lỗi đăng ký', 'Mật khẩu phải bắt đầu bằng chữ cái viết hoa');
            return;
        }

        const hasNumber = /\d/.test(user.password);
        const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(user.password);
        if (!hasNumber || !hasSpecial) {
            notify('Lỗi đăng ký', 'Mật khẩu phải chứa ít nhất 1 số và 1 ký tự đặc biệt');
            return;
        }
        if (user.password !== user.confirmPassword) {
            notify('Lỗi!', 'Mật khẩu xác nhận không khớp', 'error');
            return;
        }

        setLoading(true);
        try {
            const signupData = {
                username: user.username,
                email: user.email,
                phoneNumber: user.phoneNumber,
                password: user.password
            };

            const response = await authApi.signup(signupData);
            if (response) {
                await notify('Thành công!', 'Tạo tài khoản người dùng thành công', 'success');
                navigate("/admin/users/list", {
                    state: {
                        restorePage: location.state?.restorePage,
                        fromFullName: location.state?.fromFullName,
                        fromEmail: location.state?.fromEmail,
                        fromPhone: location.state?.fromPhone,
                        fromFullNameInput: location.state?.fromFullNameInput,
                        fromEmailInput: location.state?.fromEmailInput,
                        fromPhoneInput: location.state?.fromPhoneInput
                    }
                })
            }
        } catch (error) {
            console.error("Failed to create user:", error);
            await notify('Lỗi!', 'Có lỗi xảy ra khi tạo tài khoản', 'error');
        } finally {
            setLoading(false);
        }
    };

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
                                title="Tạo tài khoản"
                                icon={Plus}
                                bgColor="bg-[#4394C4]"
                                hoverColor="hover:bg-[#367da8]"
                                textColor={"white"}
                                disabled={loading}
                                onClick={handleSubmit}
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
                                        placeholder="Nhập tên đăng nhập"
                                        type="text"
                                        value={user.username}
                                        onChange={(e) => setUser({ ...user, username: e.target.value })}
                                        className="w-full px-3 py-1.5 border border-gray-200 rounded-md shadow-sm text-sm focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 bg-white"
                                        autoComplete="off"
                                    />
                                </div>

                                {/* Email */}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700">
                                        <span className="text-red-500 mr-1">*</span>Email
                                    </label>
                                    <input
                                        type="email"
                                        value={user.email}
                                        onChange={(e) => setUser({ ...user, email: e.target.value })}
                                        placeholder="Nhập email"
                                        className="w-full px-3 py-1.5 border border-gray-200 rounded-md shadow-sm text-sm focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 bg-white"
                                        autoComplete="off"
                                    />
                                </div>

                                {/* Phone Number */}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700">
                                        <span className="text-red-500 mr-1">*</span>Số điện thoại
                                    </label>
                                    <input
                                        type="text"
                                        value={user.phoneNumber}
                                        onChange={(e) => setUser({ ...user, phoneNumber: e.target.value })}
                                        placeholder="Nhập số điện thoại"
                                        className="w-full px-3 py-1.5 border border-gray-200 rounded-md shadow-sm text-sm focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 bg-white"
                                        autoComplete="off"
                                    />
                                </div>

                                {/* Password */}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700">
                                        <span className="text-red-500 mr-1">*</span>Mật khẩu
                                    </label>
                                    <div className="relative">
                                        <input
                                            type={showPassword ? "text" : "password"}
                                            value={user.password}
                                            onChange={(e) => setUser({ ...user, password: e.target.value })}
                                            placeholder="Nhập mật khẩu"
                                            className="w-full px-3 py-1.5 border border-gray-200 rounded-md shadow-sm text-sm focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 bg-white pr-10"
                                            autoComplete="new-password"
                                        />
                                        <button
                                            type="button"
                                            className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 cursor-pointer"
                                            onClick={() => setShowPassword(!showPassword)}
                                        >
                                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                    </div>
                                </div>

                                {/* Confirm Password */}
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700">
                                        <span className="text-red-500 mr-1">*</span>Xác nhận mật khẩu
                                    </label>
                                    <div className="relative">
                                        <input
                                            type={showConfirmPassword ? "text" : "password"}
                                            value={user.confirmPassword}
                                            onChange={(e) => setUser({ ...user, confirmPassword: e.target.value })}
                                            placeholder="Nhập lại mật khẩu"
                                            className="w-full px-3 py-1.5 border border-gray-200 rounded-md shadow-sm text-sm focus:outline-none focus:ring-1 focus:ring-sky-500 focus:border-sky-500 bg-white pr-10"
                                            autoComplete="new-password"
                                        />
                                        <button
                                            type="button"
                                            className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 cursor-pointer"
                                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                        >
                                            {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                    </div>
                                </div>

                                {/* Admin Creation Tip */}
                                <div className="mt-4 p-3 bg-sky-50 border border-sky-200 rounded-md flex items-start gap-3">
                                    <Info className="text-sky-500 mt-0.5 flex-none" size={18} />
                                    <div className="text-xs text-sky-700 leading-relaxed">
                                        <span className="font-semibold">Mẹo:</span> Muốn tạo tài khoản Admin, hãy truy cập <span className="font-medium italic">Danh sách người dùng &gt; Chi tiết người dùng</span> rồi cập nhật thuộc tính <span className="font-medium italic">Quyền</span>.
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}

