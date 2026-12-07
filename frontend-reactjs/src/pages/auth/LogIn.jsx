import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { X, Eye, EyeOff } from 'lucide-react';
import useNotification from '../../hooks/useNotification.jsx';
import authApi from '../../services/authApi';
import bgAuth from '../../assets/background_auth.jpg';

const Login = () => {
    // State to toggle password visibility
    const [showPassword, setShowPassword] = useState(false);
    const { notify, NotificationComponent } = useNotification();
    const navigate = useNavigate();
    const location = useLocation();

    // State to manage login form data
    const [loginData, setLoginData] = useState({
        username: '',
        password: '',
        rememberMe: false,
    });

    // Update state when input changes
    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setLoginData({
            ...loginData,
            [name]: type === 'checkbox' ? checked : value
        });
    };

    // Handle login logic
    const handleLogin = async (e) => {
        e.preventDefault();
        const { username, password, rememberMe } = loginData;

        // Basic validation
        if (!username || !password) {
            notify('Lỗi đăng nhập', 'Vui lòng điền đầy đủ tên đăng nhập và mật khẩu');
            return;
        }

        try {
            const response = await authApi.login(username, password, rememberMe);

            // Save the access token; the refresh token is an HttpOnly cookie set by the backend (OWASP A04-1)
            localStorage.setItem('accessToken', response.accessToken);
            localStorage.setItem('role', response.role);
            localStorage.setItem('userId', response.data.id);
            localStorage.setItem('username', response.data.username);
            localStorage.setItem('fullName', response.data.fullName);
            localStorage.setItem('isSidebarOpen', true);

            if (response.role === 'ROLE_ADMIN') {
                navigate('/admin/dashboard/overview');
            } else {
                const originPath = location.state?.from;
                const previousBookingData = location.state?.bookingData;

                if (originPath) {
                    navigate(originPath, { state: previousBookingData });
                } else {
                    navigate('/homepage');
                }
            }
        } catch (error) {
            // 429: rate limit or temporary account lockout (OWASP A07-1)
            notify('Đăng nhập thất bại', error.response?.status === 429
                ? 'Bạn đã đăng nhập sai quá nhiều lần, vui lòng thử lại sau ít phút'
                : 'Tên đăng nhập hoặc mật khẩu không chính xác', 'info');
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

    const handleSignUpButton = () => {
        navigate('/signup', { state: { from: location.state?.from, bookingData: location.state?.bookingData } });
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

            {/* Modal Container: Matches the width and style of the SignUp component */}
            <div className="relative z-20 w-full max-w-112.5 bg-[#020817] text-white rounded-xl shadow-2xl p-6 border border-gray-800">
                <button className="absolute top-5 right-5 text-gray-400 hover:text-white transition-colors cursor-pointer"
                    onClick={() => handleExitButton()}>
                    <X size={20} />
                </button>

                {/* Header */}
                <h2 className="text-lg md:text-xl font-medium mb-4 md:mb-6">Đăng nhập</h2>

                <form className="space-y-5" onSubmit={handleLogin}>
                    {/* Username Field */}
                    <div>
                        <label className="block text-sm font-medium mb-2">Tên đăng nhập</label>
                        <input
                            type="text"
                            name="username"
                            value={loginData.username}
                            onChange={handleChange}
                            placeholder="Tên đăng nhập"
                            className="w-full bg-[#0d1425] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                        />
                    </div>

                    {/* Password Field with Eye Toggle */}
                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <label className="text-sm font-medium">Mật khẩu</label>
                            <a href="#" tabIndex={-1} className="text-xs text-red-500 hover:underline"
                                onClick={() => notify('Thông báo', 'Tính năng quên mật khẩu sẽ sớm ra mắt!')}
                            >Quên mật khẩu?</a>
                        </div>
                        <div className="relative">
                            <input
                                type={showPassword ? "text" : "password"}
                                name="password"
                                value={loginData.password}
                                onChange={handleChange}
                                placeholder="Mật khẩu"
                                className="w-full bg-[#0d1425] border border-gray-700 rounded-lg px-4 py-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all pr-12"
                            />
                            <button
                                type="button"
                                tabIndex={-1}
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white transition-colors cursor-pointer"
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    {/* Remember password */}
                    <div className="flex items-center">
                        <input
                            id="rememberMe"
                            name="rememberMe"
                            type="checkbox"
                            checked={loginData.rememberMe}
                            onChange={handleChange}
                            className="h-4 w-4 ml-1 rounded border-gray-700 bg-[#0d1425] text-red-500 focus:ring-red-500 cursor-pointer"
                        />
                        <label htmlFor="rememberMe" className="ml-2 block text-sm text-gray-400">
                            Nhớ mật khẩu
                        </label>
                    </div>

                    {/* Submit Button */}
                    <button
                        type="submit"
                        className="w-full bg-linear-to-r from-red-600 to-red-400 hover:from-red-500 hover:to-red-300 text-white font-semibold py-3 px-4 rounded-full mt-2 transition-all transform active:scale-95 shadow-lg cursor-pointer"
                    >
                        Đăng nhập
                    </button>
                </form>

                {/* Footer */}
                <p className="text-center mt-6 text-sm text-gray-400">
                    Chưa có tài khoản?{' '}
                    <a className="text-red-500 hover:underline font-medium transition-colors cursor-pointer" onClick={() => handleSignUpButton()}>
                        Đăng ký ngay
                    </a>
                </p>

                {NotificationComponent}
            </div>
        </div>
    );
};

export default Login;
