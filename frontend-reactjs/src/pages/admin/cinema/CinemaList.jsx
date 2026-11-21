import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import { ChevronLeft, Plus, Landmark, Menu, RotateCw, Search } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import CinemaListItem from '../../../components/admin/table/CinemaListItem';
import cinemaApi from '../../../services/cinemaApi';
import { CinemaModel } from '../../../models/Cinema';
import PaginationFooter from '../../../components/admin/navigation/PaginationFooter';

export default function CinemaList() {
    const breadcrumbPaths = ["Quản lí rạp phim", "Danh sách rạp phim"];
    const navigate = useNavigate();

    /* --- Sidebar State Persistence --- */
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });

    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    /* --- State Management --- */
    const [cinemas, setCinemas] = useState([]);
    const [loading, setLoading] = useState(false);

    /* Pagination state */
    const [pagination, setPagination] = useState({
        currentPage: 1,
        totalPages: 0,
        totalItems: 0,
        pageSize: 10
    });

    /* --- Search state --- */
    const [searchInput, setSearchInput] = useState("");
    const [currentSearch, setCurrentSearch] = useState("");

    /* --- Data Fetching --- */
    const fetchCinemas = async (page, search = "") => {
        setLoading(true);
        try {
            const response = await cinemaApi.getAll(page, pagination.pageSize, search);
            const cinemaModels = response.cinemas.map(item => new CinemaModel(item));

            setCinemas(cinemaModels);
            setPagination(prev => ({
                ...prev,
                currentPage: response.currentPage,
                totalPages: response.totalPages,
                totalItems: response.totalItems
            }));
        } catch (error) {
            console.error("Error fetching cinemas:", error);
        } finally {
            setLoading(false);
        }
    };

    /* Fetch data on initial mount and when filters change */
    useEffect(() => {
        fetchCinemas(pagination.currentPage, currentSearch);
    }, [pagination.currentPage, currentSearch]);

    /* --- Event Handlers --- */
    const handleSearchTrigger = () => {
        setCurrentSearch(searchInput);
        setPagination(prev => ({ ...prev, currentPage: 1 }));
    };

    const handleRefresh = () => {
        setSearchInput("");
        setCurrentSearch("");
        setPagination(prev => ({ ...prev, currentPage: 1 }));
        fetchCinemas(1, "");
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= pagination.totalPages) {
            setPagination(prev => ({ ...prev, currentPage: newPage }));
        }
    };

    const handleCinemaClick = (cinemaId) => {
        navigate(`/admin/cinemas/info/${cinemaId}`);
    };

    return (
        <div className="flex flex-col min-h-screen">
            <div className="w-full sticky top-0 z-60">
                <HeaderAdmin username="Hong Quan" />
            </div>

            <div className="flex flex-1 relative overflow-hidden bg-[#f2f2f3]">
                {/* Sidebar Overlay for Mobile */}
                {isSidebarOpen && (
                    <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setIsSidebarOpen(false)} />
                )}

                {/* Left Sidebar */}
                <aside className={`
                        bg-[#031428] text-white transition-all duration-300 ease-in-out 
                        ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'} 
                        fixed md:relative z-50 overflow-y-auto flex-none
                    `}>
                    <div className="w-64 h-full"><Sidebar /></div>
                </aside>

                {/* Main Content Area */}
                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">

                    {/* Horizontal Navigation & Breadcrumbs */}
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={Landmark} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2">

                        {/* Action Buttons Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-100 bg-white">
                            <CustomButton title="Tạo rạp phim" icon={Plus} bgColor="bg-[#4394C4]" hoverColor="hover:bg-[#367da8]" textColor={"white"} onClick={() => { navigate("/admin/cinemas/add") }} />
                            <CustomButton title="Refresh" icon={RotateCw} bgColor="bg-[#4dc3f7]" hoverColor="hover:bg-[#3db0e3]" textColor={"white"} onClick={handleRefresh} />
                        </div>

                        {/* Cinema Table Container */}
                        <div className="flex-1 flex flex-col overflow-y-auto py-2">
                            <div className="grid grid-cols-10 md:grid-cols-12 gap-2 md:gap-4 items-center bg-gray-50 p-3 md:p-4 border-b border-gray-200 text-gray-900 font-bold text-[10px] md:text-[11px] uppercase tracking-wider">

                                {/* Header Column: Name and Search Bar */}
                                <div className="col-span-6 md:col-span-3 flex items-center gap-2">
                                    <span className="shrink-0">Tên rạp</span>
                                    <div className="relative flex items-center flex-1 max-w-40">
                                        <input
                                            type="text"
                                            placeholder="Tìm..."
                                            value={searchInput}
                                            onChange={(e) => setSearchInput(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && handleSearchTrigger()}
                                            className="w-full pl-1.5 pr-1.5 py-1 text-[12px] font-normal border border-gray-300 rounded focus:outline-none focus:border-blue-400 normal-case tracking-normal"
                                        />
                                        <button
                                            onClick={handleSearchTrigger}
                                            className="absolute right-1 p-1 hover:text-blue-500 transition-colors cursor-pointer"
                                        >
                                            <Search size={16} className="text-gray-400" />
                                        </button>
                                    </div>
                                </div>

                                <div className="hidden md:block md:col-span-5">Địa chỉ</div>
                                <div className="col-span-4 md:col-span-2 text-right md:text-center">Số điện thoại</div>
                                <div className="hidden md:block md:col-span-2 text-right">Ngày tạo</div>
                            </div>

                            {/* Table Data Rows */}
                            <div className="flex flex-col relative min-h-50">
                                {loading ? (
                                    <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-20">
                                        <RotateCw className="animate-spin text-blue-500" size={32} />
                                    </div>
                                ) : cinemas.length > 0 ? (
                                    cinemas.map((cinema) => (
                                        <CinemaListItem
                                            onClick={() => handleCinemaClick(cinema.id)}
                                            key={cinema.id}
                                            name={cinema.name}
                                            address={cinema.address}
                                            phoneNumber={cinema.phoneNumber}
                                            createdAt={cinema.createdAt?.toLocaleDateString('vi-VN')}
                                        />
                                    ))
                                ) : (
                                    <div className="p-10 text-center text-gray-500 italic">
                                        Không tìm thấy rạp chiếu nào phù hợp
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Footer Section: Pagination */}
                        <PaginationFooter
                            pagination={pagination}
                            onPageChange={handlePageChange}
                            unitName="rạp"
                        />
                    </div>
                </main>
            </div>
        </div>
    );
}
