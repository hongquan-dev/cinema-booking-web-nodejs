import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import { ChevronLeft, Plus, Menu, RotateCw, Search, Users } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import UserListItem from '../../../components/admin/table/UserListItem';
import PaginationFooter from '../../../components/admin/navigation/PaginationFooter';
import userApi from '../../../services/userApi';

export default function UserList() {
    const breadcrumbPaths = ["Quản lí người dùng", "Danh sách người dùng"];

    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });
    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    // --- State Management ---
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [isError, setIsError] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();


    // Pagination and Filter State
    const [pagination, setPagination] = useState({
        currentPage: location.state?.restorePage || 1,
        totalPages: 0,
        totalItems: 0,
        pageSize: 10
    });

    // Input states (temporary for typing)
    const [fullNameInput, setFullNameInput] = useState(location.state?.fromFullNameInput || "");
    const [emailInput, setEmailInput] = useState(location.state?.fromEmailInput || "");
    const [phoneInput, setPhoneInput] = useState(location.state?.fromPhoneInput || "");

    // Search query states
    const [currentFullName, setCurrentFullName] = useState(location.state?.fromFullName || "");
    const [currentEmail, setCurrentEmail] = useState(location.state?.fromEmail || "");
    const [currentPhone, setCurrentPhone] = useState(location.state?.fromPhone || "");

    // --- API Interactions ---
    const fetchUsers = async (page = pagination.currentPage) => {
        setLoading(true);
        try {
            const response = await userApi.getAll(
                page,
                pagination.pageSize,
                currentFullName,
                currentEmail,
                currentPhone
            );

            setUsers(response.users || []);
            setPagination(prev => ({
                ...prev,
                currentPage: response.currentPage || page,
                totalPages: response.totalPages || 0,
                totalItems: response.totalItems || 0
            }));
            setIsError(false);
        } catch (error) {
            console.error("Failed to fetch users:", error);
            setUsers([]);
            setIsError(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUsers(pagination.currentPage);
    }, [pagination.currentPage, currentFullName, currentEmail, currentPhone]);

    const handleSearchTrigger = (type) => {
        setPagination(prev => ({ ...prev, currentPage: 1 }));
        if (type === 'fullName') setCurrentFullName(fullNameInput);
        if (type === 'email') setCurrentEmail(emailInput);
        if (type === 'phone') setCurrentPhone(phoneInput);
    };

    const handleRefresh = () => {
        setFullNameInput("");
        setEmailInput("");
        setPhoneInput("");
        setCurrentFullName("");
        setCurrentEmail("");
        setCurrentPhone("");
        if (pagination.currentPage === 1) {
            fetchUsers(1);
        } else {
            setPagination(prev => ({ ...prev, currentPage: 1 }));
        }
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && (newPage <= pagination.totalPages || pagination.totalPages === 0)) {
            setPagination(prev => ({ ...prev, currentPage: newPage }));
        }
    };

    const handleUserClick = (userId) => {
        navigate(`/admin/users/info/${userId}`, {
            state: {
                restorePage: pagination.currentPage,
                fromFullName: currentFullName,
                fromEmail: currentEmail,
                fromPhone: currentPhone,
                fromFullNameInput: fullNameInput,
                fromEmailInput: emailInput,
                fromPhoneInput: phoneInput
            }
        });
    };

    return (
        <div className="flex flex-col min-h-screen">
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
                            <CustomButton title="Thêm người dùng" icon={Plus} bgColor="bg-[#4394C4]" hoverColor="hover:bg-[#367da8]" textColor={"white"} onClick={() => {
                                navigate("/admin/users/add", {
                                    state: {
                                        currentFullName: currentFullName,
                                        currentEmail: currentEmail,
                                        currentPhone: currentPhone,
                                        currentFullNameInput: fullNameInput,
                                        currentEmailInput: emailInput,
                                        currentPhoneInput: phoneInput,
                                        restorePage: pagination.currentPage
                                    }
                                })
                            }}
                                disabled={loading || isError} />
                            <CustomButton title="Refresh" icon={RotateCw} bgColor="bg-[#4dc3f7]" hoverColor="hover:bg-[#3db0e3]" textColor={"white"} onClick={handleRefresh} />
                        </div>

                        {/* Main Content: Movie Table */}
                        <div className="flex-1 flex flex-col overflow-y-auto py-2">
                            {/* Table Header */}
                            <div className="grid grid-cols-12 gap-2 md:gap-4 items-center bg-gray-50 p-3 md:p-4 border-b border-gray-200 text-gray-900 font-bold text-[10px] md:text-[11px] uppercase tracking-wider">

                                {/* Header: User Name & Search Input */}
                                <div className="col-span-6 md:col-span-4 lg:col-span-3 flex items-center gap-2">
                                    <span className="shrink-0">Họ tên</span>
                                    <div className="relative flex items-center flex-1 max-w-50">
                                        <input
                                            type="text"
                                            placeholder="Tìm..."
                                            value={fullNameInput}
                                            onChange={(e) => setFullNameInput(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && handleSearchTrigger('fullName')}
                                            className="w-full pl-1.5 pr-1.5 py-1 text-[12px] font-normal border border-gray-300 rounded focus:outline-none focus:border-blue-400 normal-case tracking-normal"
                                        />
                                        <button
                                            onClick={() => handleSearchTrigger('fullName')}
                                            className="absolute right-1 p-1 hover:text-blue-500 transition-colors cursor-pointer"
                                        >
                                            <Search size={14} className="text-gray-400 hover:text-blue-500" />
                                        </button>
                                    </div>
                                </div>

                                <div className="hidden md:flex md:col-span-4 lg:col-span-3 xl:col-span-2 items-center gap-2">
                                    <span className="shrink-0">Email</span>
                                    <div className="relative flex items-center flex-1 max-w-50">
                                        <input
                                            type="text"
                                            placeholder="Tìm..."
                                            value={emailInput}
                                            onChange={(e) => setEmailInput(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && handleSearchTrigger('email')}
                                            className="w-full pl-1.5 pr-1.5 py-1 text-[12px] font-normal border border-gray-300 rounded focus:outline-none focus:border-blue-400 normal-case tracking-normal"
                                        />
                                        <button
                                            onClick={() => handleSearchTrigger('email')}
                                            className="absolute right-1 p-1 hover:text-blue-500 transition-colors cursor-pointer"
                                        >
                                            <Search size={14} className="text-gray-400 hover:text-blue-500" />
                                        </button>
                                    </div>
                                </div>
                                <div className="hidden lg:flex lg:col-span-3 xl:col-span-2 items-center gap-2">
                                    <span className="shrink-0">Số điện thoại</span>
                                    <div className="relative flex items-center flex-1 max-w-50">
                                        <input
                                            type="text"
                                            placeholder="Tìm..."
                                            value={phoneInput}
                                            onChange={(e) => setPhoneInput(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && handleSearchTrigger('phone')}
                                            className="w-full pl-1.5 pr-1.5 py-1 text-[12px] font-normal border border-gray-300 rounded focus:outline-none focus:border-blue-400 normal-case tracking-normal"
                                        />
                                        <button
                                            onClick={() => handleSearchTrigger('phone')}
                                            className="absolute right-1 p-1 hover:text-blue-500 transition-colors cursor-pointer"
                                        >
                                            <Search size={14} className="text-gray-400 hover:text-blue-500" />
                                        </button>
                                    </div>
                                </div>
                                <div className="col-span-3 md:col-span-2 lg:col-span-1 text-right lg:text-center">Trạng thái</div>
                                <div className="col-span-3 md:col-span-2 text-right lg:text-center">Quyền</div>
                                <div className="hidden xl:flex xl:col-span-2 justify-end items-center">
                                    <span>Ngày tạo</span>
                                </div>
                            </div>

                            {/* Table Body */}
                            <div className="flex flex-col relative min-h-50">
                                {loading ? (
                                    <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-20">
                                        <RotateCw className="animate-spin text-blue-500" size={32} />
                                    </div>
                                ) : users.length > 0 ? (
                                    users.map((user) => (
                                        <UserListItem
                                            key={user.id}
                                            fullName={user.fullName || user.username + " (Username)"}
                                            email={user.email}
                                            phoneNumber={user.phoneNumber}
                                            role={user.role}
                                            status={user.verified}
                                            createdAt={user.createdAt ? new Date(user.createdAt).toLocaleDateString('vi-VN') : "N/A"}
                                            onClick={() => handleUserClick(user.id)}
                                        />
                                    ))
                                ) : (
                                    <div className="p-10 text-center text-gray-500 italic">
                                        Không tìm thấy người dùng nào phù hợp
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Bottom: Pagination area */}
                        <PaginationFooter
                            pagination={pagination}
                            onPageChange={handlePageChange}
                            unitName="người dùng"
                        />
                    </div>
                </main>
            </div>
        </div>
    );
}
