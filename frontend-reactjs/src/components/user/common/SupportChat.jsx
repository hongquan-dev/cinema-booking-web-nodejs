import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Headset, Maximize2, Minimize2, X } from 'lucide-react';
import { useSession } from '../../../auth/session';
import { ROLE_ADMIN, SESSION_LOADING } from '../../../auth/authLogic';
import { customerSupport } from '../../../services/supportApi';
import useSupportData from '../../../hooks/useSupportData';
import { badgeText, customerName } from '../../../utils/supportMessages';
import SupportThread from '../../common/SupportThread';

// Chat with the staff, separate from the AI assistant (ChatBot.jsx), whose button is right below this one.
const SupportChat = () => {
    const session = useSession();
    const { pathname } = useLocation();

    const isClientRoute = !['/admin', '/login', '/signup'].some((prefix) => pathname.startsWith(prefix));
    // admins answer from /admin/support
    if (!isClientRoute || session.status === SESSION_LOADING || session.user?.role === ROLE_ADMIN) return null;
    // key: another account starts with an empty chat box
    return <SupportWidget key={session.user?.id ?? 'guest'} user={session.user} isBookingRoute={pathname.startsWith('/booking/')} />;
};

const SupportWidget = ({ user, isBookingRoute }) => {
    const isLoggedIn = Boolean(user);
    const navigate = useNavigate();
    const location = useLocation();
    const [isOpen, setIsOpen] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);
    const [live, setLive] = useState(false);
    const widgetRef = useRef(null);

    // A customer who never wrote to the staff has nothing to receive: no connection until the box is opened
    const { data: summary } = useSupportData(isLoggedIn ? customerSupport.getSummary : null, live ? customerSupport.stream : null);
    const wantsLive = isLoggedIn && (isOpen || Boolean(summary?.hasConversation));
    if (wantsLive && !live) setLive(true);
    const badge = isOpen ? '' : badgeText(summary?.unreadCount);

    useEffect(() => {
        if (!isOpen) return;
        const handleClickOutside = (e) => {
            if (!widgetRef.current?.contains(e.target)) setIsOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    return (
        <div ref={widgetRef}>
            {isOpen && (
                <div
                    role="dialog"
                    aria-label="Chăm sóc khách hàng"
                    className={`fixed z-[10000] ${isExpanded
                        ? 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[95vw] h-[95dvh] max-w-[900px]' // same size as ChatBot.jsx
                        : `inset-x-3 top-[max(1rem,calc(100dvh-640px))] ${isBookingRoute ? 'bottom-40' : 'bottom-20'}
                        sm:left-auto sm:right-20 sm:top-auto sm:bottom-5 sm:w-[380px] sm:h-[550px] sm:max-h-[calc(100dvh-3rem)] md:right-[104px] md:bottom-8`}
                        bg-[#111827]/95 backdrop-blur-xl border border-white/10 rounded-[15px] shadow-2xl flex flex-col overflow-hidden`}
                >
                    <div className="flex-none py-3 px-4 border-b border-white/10 flex items-center gap-3 bg-[#e51932]/15">
                        <div className="w-10 h-10 shrink-0 rounded-xl bg-[#e51932] text-white flex items-center justify-center">
                            <Headset size={22} />
                        </div>
                        <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-white text-sm sm:text-base truncate">Chăm sóc khách hàng</h3>
                            <p className="text-xs text-gray-400 truncate">Nhân viên rạp sẽ trả lời bạn tại đây</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsExpanded((expanded) => !expanded)}
                            title={isExpanded ? 'Thu nhỏ' : 'Phóng to'}
                            aria-label={isExpanded ? 'Thu nhỏ' : 'Phóng to'}
                            className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-white/70 hover:text-white cursor-pointer"
                        >
                            {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            aria-label="Đóng"
                            className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-white/70 hover:text-white cursor-pointer"
                        >
                            <X size={20} />
                        </button>
                    </div>
                    {isLoggedIn ? (
                        <SupportThread
                            channel={customerSupport}
                            self="USER"
                            greeting={`Chào ${customerName(user)}, bộ phận chăm sóc khách hàng có thể giúp gì cho bạn?`}
                        />
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center gap-4 p-6 text-center">
                            <p className="text-sm text-gray-300">Vui lòng đăng nhập để chat với nhân viên rạp.</p>
                            <button
                                type="button"
                                onClick={() => navigate('/login', { state: { from: location.pathname + location.search } })}
                                className="px-6 py-2.5 rounded-full bg-[#e51932] hover:bg-[#c9152b] text-white text-sm font-medium transition-colors cursor-pointer"
                            >
                                Đăng nhập
                            </button>
                        </div>
                    )}
                </div>
            )}

            <button
                type="button"
                onClick={() => setIsOpen((open) => !open)}
                title="Chat với nhân viên"
                aria-label={badge ? `Chat với nhân viên, ${badge} tin nhắn chưa đọc` : 'Chat với nhân viên'}
                aria-expanded={isOpen}
                // the AI assistant's button (48px) + 12px above its own position, see ChatBot.jsx
                className={`fixed right-4 md:right-6 md:bottom-[92px] z-[9999] ${isBookingRoute ? 'bottom-[156px]' : 'bottom-20'}
                    w-12 h-12 rounded-full flex items-center justify-center bg-[#e51932] hover:bg-[#c9152b] text-white shadow-lg transition-colors active:scale-90 cursor-pointer`}
            >
                {isOpen ? <X size={24} /> : <Headset size={24} />}
                {badge && (
                    <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-white text-[#e51932] text-[11px] font-bold flex items-center justify-center">
                        {badge}
                    </span>
                )}
            </button>
        </div>
    );
};

export default SupportChat;
