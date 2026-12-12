import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Menu, X, ChevronDown, User, Ticket, LogOut, QrCode } from 'lucide-react';
import logo from '../../../assets/NCC_Logo.jpg';
import { useLogout, useSession } from '../../../auth/session';

const HeaderClient = () => {
    const navigate = useNavigate();
    const location = useLocation();

    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
    const userMenuRef = useRef(null);

    // Logged-in state and name come from the in-memory, server-confirmed session (GET /api/users/me)
    const session = useSession();
    const isLoggedIn = session.status === 'authenticated';
    const userName = session.user?.username;
    const fullName = session.user?.fullName;
    const displayName = () => {
        if (fullName !== null && fullName !== undefined && fullName !== '' && fullName !== 'null' && fullName !== 'undefined') {
            return fullName;
        }
        return userName;
    };

    const navItems = [
        { title: 'Trang chủ', path: '/homepage' },
        { title: 'Lịch chiếu', path: '/showtimes' },
        { title: 'Tin tức', path: '/news' },
        { title: 'Khuyến mãi', path: '/promotions' },
        { title: 'Giá vé', path: '/ticket-prices' },
        { title: 'Liên hoan phim', path: '/festivals' },
        { title: 'Giới thiệu', path: '/about' },
    ];

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
                setIsUserMenuOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // OWASP A07-10: client state is cleared even if the logout API fails, then /login
    const logout = useLogout();
    const handleLogout = async () => {
        setIsUserMenuOpen(false);
        setIsSidebarOpen(false);
        await logout();
    };

    const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);

    // Mobile drawer open: the page behind does not scroll
    useEffect(() => {
        if (!isSidebarOpen) return undefined;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previous; };
    }, [isSidebarOpen]);

    return (
        <>
            {/* --- Main Header --- */}
            <header className="w-full bg-[#10141b]/50 backdrop-blur-md text-white sticky top-0 z-[100] shadow-lg border-b border-white/5">
                <div className="max-w-7xl mx-auto px-4 h-16 md:h-20 flex items-center justify-between">
                    {/* Logo Section */}
                    <div className="flex items-center group cursor-pointer" onClick={() => navigate('/')}>
                        <div className="flex items-center gap-2 transition-transform duration-300">
                            <div className="w-12 h-8 bg-white rounded-sm flex items-center justify-center overflow-hidden">
                                <img src={logo} alt="Cinema Logo" className="w-full h-full object-contain rounded-sm" />
                            </div>
                            <div className="leading-tight uppercase font-semibold text-[10px]">
                                <p>National</p>
                                <p>Cinema</p>
                                <p>Center</p>
                            </div>
                        </div>
                    </div>

                    {/* Desktop Navigation */}
                    <nav className="hidden min-[1200px]:flex items-center gap-8">
                        {navItems.map((item, index) => (
                            <Link
                                key={index}
                                to={item.path}
                                className={`text-[16px] font-medium transition-all duration-300 hover:text-red-500 hover:scale-110 ${location.pathname === item.path ? 'text-red-500 scale-105' : 'text-gray-200'
                                    }`}
                            >
                                {item.title}
                            </Link>
                        ))}
                    </nav>

                    {/* Action Buttons */}
                    <div className="hidden min-[1200px]:flex items-center gap-4">
                        {!isLoggedIn ? (
                            <>
                                <button onClick={() => navigate('/signup')} className="px-6 py-2 rounded-full border border-gray-500 hover:bg-gray-800 transition-all text-sm font-medium cursor-pointer">
                                    Đăng ký
                                </button>
                                <button onClick={() => navigate('/login')} className="px-6 py-2 rounded-full bg-gradient-to-r from-red-700 to-red-500 hover:brightness-110 transition-all text-sm font-semibold cursor-pointer">
                                    Đăng nhập
                                </button>
                            </>
                        ) : (
                            /* --- User Dropdown --- */
                            <div className="relative" ref={userMenuRef}>
                                <button
                                    onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                                    className="flex items-center gap-3 px-3 py-1.5 rounded-lg hover:bg-white/5 transition-all cursor-pointer group"
                                >
                                    <div className="w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center border border-gray-600">
                                        <User size={18} className="text-gray-300" />
                                    </div>
                                    <span className="font-medium text-[15px]">{displayName()}</span>
                                    <ChevronDown size={16} className={`transition-transform duration-300 ${isUserMenuOpen ? 'rotate-180' : ''}`} />
                                </button>

                                {/* Dropdown Menu */}
                                <div className={`
                                    absolute top-full right-0 mt-3 w-51.5 bg-[#10141b] border border-gray-800 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] z-50 py-2 overflow-hidden
                                    transition-all duration-300 ease-out origin-top-right
                                    ${isUserMenuOpen
                                        ? 'opacity-100 scale-100 translate-y-0 visible'
                                        : 'opacity-0 scale-95 -translate-y-2 invisible'}
                                `}>
                                    <button className="w-full flex items-center gap-3 px-4 py-3 text-[15px] text-white hover:text-red-500 transition-colors cursor-pointer font-medium"
                                        onClick={() => navigate('/profile')}>
                                        <User size={18} />
                                        Thông tin cá nhân
                                    </button>
                                    <button className="w-full flex items-center gap-3 px-4 py-3 text-[15px] text-white hover:text-red-500 transition-colors cursor-pointer"
                                        onClick={() => navigate('/my-tickets')}>
                                        <Ticket size={16} />
                                        Các vé đã đặt
                                    </button>
                                    <button className="w-full flex items-center gap-3 px-4 py-3 text-[15px] text-white hover:text-red-500 transition-colors cursor-pointer"
                                        onClick={() => navigate('/checkin')}>
                                        <QrCode size={16} />
                                        Check-in tại quầy
                                    </button>
                                    <hr className="border-gray-800 my-1" />
                                    <button
                                        onClick={handleLogout}
                                        className="w-full flex items-center gap-3 px-4 py-3 text-[15px] text-white hover:text-red-500 transition-colors cursor-pointer"
                                    >
                                        <LogOut size={18} />
                                        Đăng xuất
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Mobile Menu Toggle */}
                    <button className="min-[1200px]:hidden p-2 -mr-2 text-white hover:text-white cursor-pointer" onClick={toggleSidebar} aria-label="Mở menu">
                        <Menu size={26} />
                    </button>
                </div>
            </header>

            {/* Overlay */}
            <div
                className={`fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity duration-300 z-[10000] ${isSidebarOpen ? 'opacity-100 visible' : 'opacity-0 invisible'
                    }`}
                onClick={toggleSidebar}
            ></div>

            {/* Sidebar Panel */}
            <div className={`fixed top-0 right-0 h-full w-64 max-w-[80vw] bg-[#141a21] z-[10001] shadow-2xl transform transition-transform duration-500 ease-out ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full'
                }`}>
                <div className="pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))] px-4 flex flex-col h-full overflow-y-auto">
                    <div className="flex items-center justify-between gap-3 mb-4">
                        {isLoggedIn ? (
                            <div className="flex items-center gap-2 min-w-0">
                                <div className="w-8 h-8 shrink-0 rounded-full bg-gray-700 flex items-center justify-center border border-gray-600">
                                    <User size={18} className="text-gray-300" />
                                </div>
                                <span className="font-medium text-[15px] text-white truncate">{displayName()}</span>
                            </div>
                        ) : <span />}
                        <button onClick={toggleSidebar} aria-label="Đóng menu" className="shrink-0 text-white hover:text-white transition-transform hover:rotate-90 duration-300 cursor-pointer">
                            <X size={26} />
                        </button>
                    </div>

                    <nav className="flex flex-col gap-4">
                        {navItems.map((item, index) => (
                            <Link
                                key={index}
                                to={item.path}
                                onClick={toggleSidebar}
                                className={`text-md font-medium py-2 transition-all ${location.pathname === item.path ? 'text-red-500 border-l-4 border-red-500 pl-4 bg-red-500/5' : 'text-white hover:pl-2'
                                    }`}
                            >
                                {item.title}
                            </Link>
                        ))}
                    </nav>

                    {/* Action Area (Bottom of Sidebar) */}
                    <div className="mt-auto pt-6 border-t border-gray-800 flex flex-col gap-3">
                        {!isLoggedIn ? (
                            <>
                                <button onClick={() => { navigate('/login'); toggleSidebar(); }} className="w-full py-3 rounded-xl bg-gradient-to-r from-red-700 to-red-500 text-white font-bold text-sm tracking-wide shadow-lg shadow-red-900/20">
                                    Đăng nhập
                                </button>
                                <button onClick={() => { navigate('/signup'); toggleSidebar(); }} className="w-full py-3 rounded-xl border border-white/10 bg-white/5 text-gray-200 font-medium text-sm">
                                    Đăng ký
                                </button>
                            </>
                        ) : (
                            <div className="flex flex-col gap-4">
                                <button className="flex items-center w-full text-white hover:bg-white/5 rounded-lg transition-colors font-medium"
                                    onClick={() => { navigate('/profile'); toggleSidebar(); }}>
                                    Thông tin cá nhân
                                </button>
                                <button className="flex items-center w-full text-white hover:bg-white/5 rounded-lg transition-colors font-medium"
                                    onClick={() => { navigate('/my-tickets'); toggleSidebar(); }}>
                                    Các vé đã đặt
                                </button>
                                <button className="flex items-center w-full text-white hover:bg-white/5 rounded-lg transition-colors font-medium"
                                    onClick={() => { navigate('/checkin'); toggleSidebar(); }}>
                                    Check-in tại quầy
                                </button>
                                <button onClick={handleLogout} className="flex items-center w-full text-white hover:bg-white/5 rounded-lg transition-colors mt-2 gap-2 font-bold">
                                    <LogOut size={22} /> Đăng xuất
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
};

export default HeaderClient;
