import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { X, Eye, EyeOff } from 'lucide-react';
import useNotification from '../../hooks/useNotification.jsx';
import authApi from '../../services/authApi';
import { startSession } from '../../auth/session';
import { ROLE_ADMIN } from '../../auth/authLogic';
import {
    classifyLoginError, isValidOtpCode, normalizeOtp,
    LOGIN_LOCKED, LOGIN_MFA_REQUIRED, LOGIN_NETWORK, LOGIN_INVALID,
} from '../../auth/mfaLogic';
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
    // OWASP A07-9: second step (TOTP) shown after 401 {code: "MFA_REQUIRED"}
    const [mfaStep, setMfaStep] = useState(false);
    const [otp, setOtp] = useState('');

    // Update state when input changes
    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setLoginData({
            ...loginData,
            [name]: type === 'checkbox' ? checked : value
        });
        // other credentials -> back to step 1
        if (mfaStep && (name === 'username' || name === 'password')) {
            setMfaStep(false);
            setOtp('');
        }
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
        if (mfaStep && !isValidOtpCode(otp)) {
            notify('Lỗi đăng nhập', 'Mã xác thực gồm đúng 6 chữ số');
            return;
        }

        try {
            const response = await authApi.login(username, password, rememberMe, mfaStep ? normalizeOtp(otp) : undefined);

            // OWASP A04-1: the access token stays in memory; the refresh token is an HttpOnly cookie set by the backend.
            // OWASP A01-10: the role used by the route guards comes from GET /api/users/me, not from the client.
            const me = await startSession(response.accessToken);
            localStorage.setItem('isSidebarOpen', true);

            if (me.role === ROLE_ADMIN) {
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
            const kind = classifyLoginError(error);
            if (kind === LOGIN_MFA_REQUIRED) {
                setMfaStep(true);
                setOtp('');
                notify('Xác thực hai bước', 'Nhập mã 6 số từ ứng dụng Authenticator để tiếp tục', 'info');
                return;
            }
            // 429: rate limit or temporary account lockout (OWASP A07-1)
            const message = kind === LOGIN_LOCKED
                ? 'Bạn đã đăng nhập sai quá nhiều lần, vui lòng thử lại sau ít phút'
                : kind === LOGIN_NETWORK
                    ? 'Không thể kết nối tới máy chủ, vui lòng thử lại'
                    : kind === LOGIN_INVALID
                        ? (mfaStep ? 'Thông tin đăng nhập hoặc mã xác thực không chính xác' : 'Tên đăng nhập hoặc mật khẩu không chính xác')
                        : 'Đã có lỗi xảy ra, vui lòng thử lại';
            if (mfaStep) setOtp('');
            notify('Đăng nhập thất bại', message, 'info');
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

                    {/* OWASP A07-9: TOTP code (second step) */}
                    {mfaStep && (
                        <div>
                            <label htmlFor="otp" className="block text-sm font-medium mb-2">Mã xác thực (6 số)</label>
                            <input
                                id="otp"
                                type="text"
                                name="otp"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={7}
                                autoFocus
                                value={otp}
                                onChange={(e) => setOtp(e.target.value.replace(/[^\d ]/g, ''))}
                                placeholder="123456"
                                className="w-full bg-[#0d1425] border border-gray-700 rounded-lg px-4 py-3 tracking-widest focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
                            />
                            <p className="text-xs text-gray-400 mt-1">Mở ứng dụng Authenticator và nhập mã hiện tại của CinemaBooking.</p>
                        </div>
                    )}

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
                        {mfaStep ? 'Xác nhận' : 'Đăng nhập'}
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
