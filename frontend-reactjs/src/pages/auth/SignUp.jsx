import { useState } from 'react';
import { X, Eye, EyeOff } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import useNotification from '../../hooks/useNotification.jsx';
import authApi from '../../services/authApi';
import bgAuth from '../../assets/background_auth.jpg';

const SignUp = () => {
    const [showPassword, setShowPassword] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const { notify, NotificationComponent } = useNotification();

    const [formData, setFormData] = useState({
        username: '',
        email: '',
        phoneNumber: '',
        password: '',
        confirmPassword: ''
    });

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSignUp = async (e) => {
        e.preventDefault();
        const { username, email, phoneNumber, password, confirmPassword } = formData;

        if (!email.endsWith('@gmail.com')) {
            notify('Lỗi đăng ký', 'Email phải có đuôi @gmail.com');
            return;
        }
        const phoneRegex = /^\d{1,10}$/;
        if (!phoneRegex.test(phoneNumber)) {
            notify('Lỗi đăng ký', 'Số điện thoại phải là số và tối đa 10 số');
            return;
        }
        if (password.length < 8) {
            notify('Lỗi đăng ký', 'Mật khẩu phải có ít nhất 8 ký tự');
            return;
        }
        if (!/^[A-Z]/.test(password)) {
            notify('Lỗi đăng ký', 'Mật khẩu phải bắt đầu bằng chữ cái viết hoa');
            return;
        }
        const hasNumber = /\d/.test(password);
        const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);
        if (!hasNumber || !hasSpecial) {
            notify('Lỗi đăng ký', 'Mật khẩu phải chứa ít nhất 1 số và 1 ký tự đặc biệt');
            return;
        }
        if (password !== confirmPassword) {
            notify('Lỗi đăng ký', 'Mật khẩu và mật khẩu xác nhận không khớp');
            return;
        }

        try {
            const response = await authApi.signup({ username, email, phoneNumber, password });

            const originPath = location.state?.from;
            const previousBookingData = location.state?.bookingData;

            if (originPath) {
                await notify('Đăng kí thành công', 'Đăng nhập để thanh toán ngay', 'info');
                navigate(originPath, { state: previousBookingData });
            } else {
                await notify('Đăng kí thành công', 'Tài khoản của bạn đã được tạo! Đăng nhập ngay', 'info');
                navigate('/login');
            }
        }
        catch (error) {
            notify('Đăng ký thất bại', 'Đã có lỗi xảy ra. Vui lòng thử lại.', 'error');
        }
    };

    const handleExitButton = () => {
        const originPath = location.state?.from;
        const previousBookingData = location.state?.bookingData;

        if (originPath) {
            navigate(originPath, { state: previousBookingData });
        } else {
            navigate('/homepage');
        }
    }

    return (
        <div className="flex items-center justify-center min-h-screen p-4">
            <div
                className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat scale-100"
                style={{
                    backgroundImage: `url(${bgAuth})`,
                    filter: 'blur(8px)'
                }}
            />

            <div className="absolute inset-0 z-10 bg-gradient-to-br from-black/80 via-red-950/50 to-black/80 backdrop-blur-[2px]" />

            {/* Modal Container */}
            <div className="relative w-full max-w-137.5 z-20 bg-[#020817] text-white rounded-xl shadow-2xl p-6 border border-gray-800">
                {NotificationComponent}
                <button className="absolute top-5 right-5 text-gray-400 hover:text-white transition-colors cursor-pointer"
                    onClick={() => handleExitButton()}>
                    <X size={20} />
                </button>

                {/* Header */}
                <h2 className="text-lg md:text-xl font-medium mb-4 md:mb-6">Đăng ký</h2>

                <form className="space-y-5" onSubmit={handleSignUp}>
                    {/* Username Field */}
                    <div>
                        <label className="block text-sm font-medium mb-2">Tên đăng nhập</label>
                        <input
                            type="text"
                            name="username"
                            value={formData.username}
                            onChange={handleChange}
                            placeholder="Tên đăng nhập"
                            className="w-full bg-[#0d1425] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                        />
                    </div>

                    {/* Email Field */}
                    <div>
                        <label className="block text-sm font-medium mb-2">Email</label>
                        <input
                            type="email"
                            name="email"
                            value={formData.email}
                            onChange={handleChange}
                            placeholder="Email"
                            className="w-full bg-[#0d1425] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                        />
                    </div>

                    {/* Phone Field */}
                    <div>
                        <label className="block text-sm font-medium mb-2">Số điện thoại</label>
                        <input
                            type="tel"
                            name="phoneNumber"
                            value={formData.phoneNumber}
                            onChange={handleChange}
                            placeholder="Số điện thoại"
                            className="w-full bg-[#0d1425] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                        />
                    </div>

                    {/* Password Row */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium mb-2">Mật khẩu</label>
                            <div className="relative">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    name="password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    placeholder="Mật khẩu"
                                    className="w-full bg-[#0d1425] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all pr-10"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    tabIndex={-1}
                                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white transition-colors cursor-pointer"
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-medium mb-2">Xác nhận mật khẩu</label>
                            <div className="relative">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    name="confirmPassword"
                                    value={formData.confirmPassword}
                                    onChange={handleChange}
                                    placeholder="Xác nhận mật khẩu"
                                    className="w-full bg-[#0d1425] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all pr-10"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    tabIndex={-1}
                                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white transition-colors cursor-pointer"
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        className="w-full bg-linear-to-r from-red-600 to-red-400 hover:from-red-500 hover:to-red-300 text-white font-semibold py-3 px-4 rounded-full mt-4 transition-all transform active:scale-95 shadow-lg cursor-pointer"
                    >
                        Đăng ký
                    </button>
                </form>

                {/* Footer */}
                <p className="text-center mt-6 text-sm text-gray-400">
                    Bạn đã có tài khoản?{' '}
                    <a className="text-red-500 hover:underline font-medium transition-colors cursor-pointer" onClick={() => navigate("/login")}>
                        Đăng nhập
                    </a>
                </p>
            </div>
        </div>
    );
};

export default SignUp;
