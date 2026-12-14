import { useState } from 'react';
import {
    ChevronDown, ChevronUp, LayoutDashboard,
    Film, Clock, ShoppingCart, Ticket, FileText, Users, Tags, Globe, Beer, Landmark, Headset
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import useSupportData from '../../../hooks/useSupportData';
import { adminSupport } from '../../../services/supportApi';
import { badgeText } from '../../../utils/supportMessages';

// Reusable sub-component for sidebar links with dropdowns
const SidebarItem = ({ icon: Icon, title, children, path, isActive = false, onClick, badge }) => {
    const [isOpen, setIsOpen] = useState(isActive);

    const handleItemClick = () => {
        if (children) {
            setIsOpen(!isOpen);
        } else if (onClick && path) {
            onClick(path);
        }
    };

    return (
        <div className="w-full">
            <button
                onClick={handleItemClick}
                className={`flex items-center justify-between w-full px-3 py-4 transition-colors duration-200 cursor-pointer
                    ${isActive ? 'text-white bg-slate-700 border-l-4 border-[#3077fe]' : 'text-gray-400 hover:bg-slate-800 hover:text-white'}`}>

                <div className="flex items-center gap-3">
                    {Icon && <Icon size={18} className={isActive ? 'text-[#3077fe]' : ''} />}
                    <span className="text-sm font-medium">{title}</span>
                </div>

                {badge && (
                    <span className="min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center">{badge}</span>
                )}
                {children && (isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />)}
            </button>

            {isOpen && children && (
                <div className="bg-[#050c16] flex flex-col">
                    {children}
                </div>
            )}
        </div>
    );
};

const Sidebar = () => {
    const navigate = useNavigate();
    const location = useLocation();

    const checkActive = (path) => location.pathname === path;
    const { data: support } = useSupportData(adminSupport.getUnread, adminSupport.stream);
    const isParentActive = (subPaths) => subPaths.some(path => location.pathname.startsWith(path));

    return (
        <aside className="w-full h-full bg-[#0a1929] text-gray-300 overflow-y-auto border-r border-slate-800 shadow-xl">
            <div>
                <SidebarItem
                    icon={LayoutDashboard}
                    title="Bảng điều khiển"
                    isActive={checkActive("/admin/dashboard")}
                >
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/dashboard/overview") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/dashboard/overview")}
                    >
                        Tổng quan
                    </button>
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/dashboard/movies-revenue") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/dashboard/movies-revenue")}
                    >
                        Doanh thu theo phim
                    </button>
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/dashboard/cinemas-revenue") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/dashboard/cinemas-revenue")}
                    >
                        Doanh thu theo rạp
                    </button>
                </SidebarItem>

                <SidebarItem
                    icon={Landmark}
                    title="Quản lí rạp phim"
                    isActive={isParentActive(["/admin/cinemas"])}
                >
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/cinemas/list") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/cinemas/list")}
                    >
                        Danh sách rạp phim
                    </button>
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/cinemas/add") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/cinemas/add")}
                    >
                        Tạo rạp phim
                    </button>
                </SidebarItem>

                <SidebarItem
                    icon={Film}
                    title="Quản lí phim"
                    isActive={isParentActive(["/admin/movies"])}
                >
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/movies/list") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/movies/list")}
                    >
                        Danh sách phim
                    </button>
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/movies/add") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/movies/add")}
                    >
                        Tạo phim
                    </button>
                </SidebarItem>

                <SidebarItem
                    icon={Clock}
                    title="Quản lí suất chiếu"
                    isActive={isParentActive(["/admin/showtimes"])}
                >
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/showtimes/list") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/showtimes/list")}
                    >
                        Danh sách suất chiếu
                    </button>
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/showtimes/add") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/showtimes/add")}
                    >
                        Tạo suất chiếu
                    </button>

                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/showtimes/date") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/showtimes/date")}
                    >
                        Chọn ngày chiếu
                    </button>
                </SidebarItem>

                <SidebarItem icon={ShoppingCart} title="Quản lí đơn hàng" isActive={isParentActive(["/admin/orders"])}>
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/orders/list") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/orders/list")}
                    >
                        Danh sách đơn hàng
                    </button>
                </SidebarItem>

                <SidebarItem
                    icon={Ticket}
                    title="Quản lí giá vé"
                    isActive={isParentActive(["/admin/ticket-prices"])}
                >
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/ticket-prices/list") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/ticket-prices/list")}
                    >
                        Danh sách giá vé
                    </button>
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/ticket-prices/add") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/ticket-prices/add")}
                    >
                        Tạo giá vé
                    </button>
                </SidebarItem>

                <SidebarItem
                    icon={FileText}
                    title="Quản lí bài viết"
                    isActive={isParentActive(["/admin/posts"])}
                >
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/posts/list") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/posts/list")}
                    >
                        Danh sách bài viết
                    </button>
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/posts/add") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/posts/add")}
                    >
                        Tạo bài viết
                    </button>
                </SidebarItem>

                <SidebarItem icon={Users} title="Quản lí người dùng" isActive={isParentActive(["/admin/users"])}>
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/users/list") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/users/list")}
                    >
                        Danh sách người dùng
                    </button>
                    <button
                        className={`py-3 pl-11 pr-4 text-sm text-left transition-all cursor-pointer w-full
                            ${checkActive("/admin/users/add") ? 'bg-[#3077fe] text-white' : 'text-gray-400 hover:text-white hover:bg-slate-800'}`}
                        onClick={() => navigate("/admin/users/add")}
                    >
                        Thêm tài khoản
                    </button>
                </SidebarItem>

                <SidebarItem
                    icon={Headset}
                    title="Chăm sóc khách hàng"
                    path="/admin/support"
                    isActive={isParentActive(["/admin/support"])}
                    onClick={navigate}
                    badge={badgeText(support?.unreadConversations)}
                />

                <SidebarItem icon={Tags} title="Quản lí thể loại" path="/admin/genres" isActive={checkActive("/admin/genres")} />
                <SidebarItem icon={Globe} title="Quản lí quốc gia" path="/admin/countries" isActive={checkActive("/admin/countries")} />
                <SidebarItem icon={Beer} title="Combo & Đồ uống" path="/admin/combos" isActive={checkActive("/admin/combos")} />
            </div>
        </aside >
    );
};

export default Sidebar;
