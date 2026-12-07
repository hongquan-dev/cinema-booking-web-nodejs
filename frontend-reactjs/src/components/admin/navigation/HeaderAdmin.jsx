import React, { useState, useEffect } from 'react';
import { User, LogOut, ChevronDown, Bell, ShieldCheck, Activity, Users, Clock as ClockIcon, Sparkles, Settings } from 'lucide-react';
import { useLogout, useSession } from '../../../auth/session';
import { useNavigate } from 'react-router-dom';
import useConfirm from '../../../hooks/useConfirm';

const HeaderAdmin = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [time, setTime] = useState(new Date().toLocaleTimeString());
    const navigate = useNavigate();
    const { confirm, ConfirmComponent } = useConfirm();

    useEffect(() => {
        const timer = setInterval(() => setTime(new Date().toLocaleTimeString()), 1000);
        return () => clearInterval(timer);
    }, []);

    // Display only: the in-memory, server-confirmed session (GET /api/users/me)
    const session = useSession();
    const storedName = session.user?.fullName;
    const userName = session.user?.username || '';
    const fullName = (storedName && storedName !== "null" && storedName.trim() !== '') ? storedName : userName;
    const firstLetter = (fullName.charAt(0) || '?').toUpperCase();
    const logout = useLogout();

    // Handle when user clicks logout
    const handleLogout = async () => {
        try {
            const tmp = await confirm("Đăng xuất", "Bạn có chắc chắn muốn đăng xuất?");
            setIsOpen(false);
            // OWASP A07-10: client state is cleared even if the logout API fails, then /login
            if (tmp) await logout();
            return;
        }
        catch (error) {
            console.error("Log out failed:", error);
        }
    }

    return (
        <header className="w-full h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 shadow-sm relative z-30">
            {/* Top Accent Bar */}
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-linear-to-r from-transparent via-blue-500 to-transparent opacity-50"></div>
            {ConfirmComponent}

            {/* Background Decorative Dots */}
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{ backgroundImage: 'radial-gradient(#000 1px, transparent 1px)', backgroundSize: '20px 20px' }}></div>

            {/* Left side: Logo & Branding */}
            <div className="flex items-center gap-6 relative z-10">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-[#031428] rounded-xl flex items-center justify-center text-white shadow-xl rotate-3 hover:rotate-0 transition-transform cursor-pointer">
                        <ShieldCheck size={22} className="text-blue-400" />
                    </div>
                    <div className="">
                        <div className="flex items-center gap-2">
                            <h2 className="text-[15px] font-black text-gray-800 tracking-tight leading-none uppercase">CineAdmin</h2>
                            <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full font-bold">V.1.0</span>
                        </div>
                        <p className="text-[10px] text-gray-400 font-bold mt-1 flex items-center gap-1">
                            <Sparkles size={10} className="text-yellow-500" /> Professional Dashboard
                        </p>
                    </div>
                </div>
                <div className="h-8 w-px bg-gray-100 hidden lg:block"></div>
                <div className="hidden lg:flex items-center gap-2 text-gray-500 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-100">
                    <ClockIcon size={14} className="text-blue-500" />
                    <span className="text-[12px] font-mono font-bold text-gray-600 w-20">{time}</span>
                </div>
            </div>

            {/* Middle side: System Stats */}
            <div className="hidden md:flex items-center gap-10 px-8 py-2 bg-[#fcfcfd]/80 backdrop-blur-sm rounded-2xl border border-gray-100 shadow-inner relative z-10">
                <div className="flex flex-col items-center">
                    <div className="flex items-center gap-1.5">
                        <Activity size={12} className="text-blue-500" />
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Latency</span>
                    </div>
                    <span className="text-[12px] font-bold text-gray-700">9ms <span className="text-[9px] text-green-500 font-bold">Normal</span></span>
                </div>
                <div className="h-6 w-px bg-gray-200"></div>
                <div className="flex flex-col items-center">
                    <div className="flex items-center gap-1.5">
                        <Users size={12} className="text-purple-500" />
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Active</span>
                    </div>
                    <span className="text-[12px] font-bold text-gray-700">1,204 <span className="text-[9px] text-blue-500 font-bold">Live</span></span>
                </div>
            </div>

            {/* Right side: Actions & Profile */}
            <div className="flex items-center gap-4 relative z-20">
                <button className="relative w-9 h-9 flex items-center justify-center text-gray-500 hover:bg-blue-50 hover:text-blue-600 rounded-full transition-all group cursor-pointer">
                    <Bell size={20} className="group-hover:rotate-12 transition-transform cursor-pointer" />
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-red-500 border-2 border-white rounded-full text-[9px] text-white flex items-center justify-center font-bold font-mono">3</span>
                </button>

                <div className="h-8 w-px bg-gray-200 mx-1"></div>

                <div className="relative">
                    <button
                        className="flex items-center gap-3 pl-1 pr-2 py-1 rounded-2xl hover:bg-gray-50 transition-all border border-transparent hover:border-gray-200 cursor-pointer"
                        onClick={() => setIsOpen(!isOpen)}
                    >
                        <div className="relative">
                            <div className="w-10 h-10 rounded-xl bg-linear-to-br from-blue-600 via-blue-700 to-indigo-900 flex items-center justify-center text-white text-[14px] font-black shadow-lg border-2 border-white transform hover:scale-105 transition-transform">
                                {firstLetter}
                            </div>
                            <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 border-[3px] border-white rounded-full shadow-sm"></div>
                        </div>
                        <div className="text-right hidden sm:block">
                            <p className="text-[13px] font-black text-gray-800 leading-none">{fullName}</p>
                            <span className="inline-block mt-1 text-[9px] font-black text-white bg-[#4394C4] px-1.5 py-0.5 rounded-md uppercase tracking-wider">Admin</span>
                        </div>
                        <ChevronDown size={14} className={`text-gray-400 transition-transform duration-500 ${isOpen ? 'rotate-180 text-blue-600' : ''}`} />
                    </button>

                    {/* CSS-only Overlay: use invisible/visible instead of conditional rendering to allow transitions */}
                    <div
                        className={`fixed inset-0 z-40 bg-transparent transition-all ${isOpen ? 'visible' : 'invisible'}`}
                        onClick={() => setIsOpen(false)}
                    ></div>

                    {/* CSS-only Dropdown: animated using opacity, scale and transform properties */}
                    <div className={`
                        absolute right-0 mt-3 w-60 bg-white border border-gray-100 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] z-50 py-2 overflow-hidden
                        transition-all duration-300 ease-out origin-top-right
                        ${isOpen
                            ? 'opacity-100 scale-100 translate-y-0 visible'
                            : 'opacity-0 scale-95 -translate-y-2 invisible'}
                    `}>
                        <div className="px-5 py-2 mb-1 bg-gray-50/50">
                            <p className="text-[9px] text-gray-400 font-black uppercase tracking-[0.2em]">Cài đặt tài khoản</p>
                        </div>

                        <button className="w-full flex items-center gap-4 px-5 py-3 text-[13px] text-gray-600 hover:bg-blue-50 hover:text-blue-600 transition-all group cursor-pointer"
                            onClick={() => navigate('/admin/profile')}
                        >
                            <div className="w-8 h-8 bg-gray-100 rounded-xl flex items-center justify-center group-hover:bg-white transition-colors"><User size={15} /></div>
                            <span className="font-bold">Hồ sơ cá nhân</span>
                        </button>

                        <button className="w-full flex items-center gap-4 px-5 py-3 text-[13px] text-gray-600 hover:bg-blue-50 hover:text-blue-600 transition-all group cursor-pointer"
                            onClick={() => navigate('/admin/movies/list')}
                        >
                            <div className="w-8 h-8 bg-gray-100 rounded-xl flex items-center justify-center group-hover:bg-white transition-colors"><Settings size={15} /></div>
                            <span className="font-bold">Công cụ quản lí</span>
                        </button>

                        <div className="h-px bg-gray-50 my-1 mx-5"></div>

                        <button className="w-full flex items-center gap-4 px-5 py-3 text-[13px] text-red-500 hover:bg-red-50 transition-all group cursor-pointer"
                            onClick={handleLogout}
                        >
                            <div className="w-8 h-8 bg-red-100 rounded-xl flex items-center justify-center group-hover:bg-red-500 group-hover:text-white transition-all"><LogOut size={15} /></div>
                            <span className="font-black">Đăng xuất</span>
                        </button>
                    </div>
                </div>
            </div>
        </header>
    );
};

export default HeaderAdmin;
