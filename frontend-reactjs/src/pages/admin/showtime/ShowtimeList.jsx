import React, { useState, useEffect, useCallback } from 'react';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import { ChevronLeft, Plus, Menu, RotateCw, Search, MapPin, Building2, Clock } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import ShowtimeListItem from '../../../components/admin/table/ShowtimeListItem';
import PaginationFooter from '../../../components/admin/navigation/PaginationFooter';
import showtimeApi from '../../../services/showtimeApi';
import AddShowtime from './AddShowtime';
import ShowtimeInformation from './ShowtimeInformation';

export default function ShowtimeList() {
    const breadcrumbPaths = ["Quản lí suất chiếu", "Danh sách suất chiếu"];

    /* --- Sidebar States --- */
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });

    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    /* --- Data Management States --- */
    const [isAddShowtimeOpen, setIsAddShowtimeOpen] = useState(false);
    const [isShowtimeInfoOpen, setIsShowtimeInfoOpen] = useState(false);
    const [showtimeIdWasClicked, setShowtimeIdWasClicked] = useState(null);

    const [showtimes, setShowtimes] = useState([]);
    const [loading, setLoading] = useState(false);
    const [pagination, setPagination] = useState({
        currentPage: 1,
        totalPages: 1,
        totalItems: 0,
        pageSize: 10
    });

    /* --- Search Inputs (what user types) --- */
    const [movieSearchInput, setMovieSearchInput] = useState("");
    const [roomSearchInput, setRoomSearchInput] = useState("");
    const [cinemaSearchInput, setCinemaSearchInput] = useState("");

    /* --- Applied Filters (what is currently used in API calls) --- */
    const [appliedMovieSearch, setAppliedMovieSearch] = useState("");
    const [appliedRoomSearch, setAppliedRoomSearch] = useState("");
    const [appliedCinemaSearch, setAppliedCinemaSearch] = useState("");

    /* --- API Logic --- */
    const fetchShowtimes = useCallback(async (page, movieSearch = appliedMovieSearch, roomSearch = appliedRoomSearch, cinemaSearch = appliedCinemaSearch) => {
        setLoading(true);
        try {
            const response = await showtimeApi.getAll(page, pagination.pageSize, movieSearch, roomSearch, cinemaSearch);
            setShowtimes(response.showtimes || []);
            setPagination({
                currentPage: response.currentPage || 1,
                totalPages: response.totalPages || 1,
                totalItems: response.totalItems || 0,
                pageSize: response.pageSize || pagination.pageSize
            });
        } catch (error) {
            console.error("Error fetching showtimes:", error);
        } finally {
            setLoading(false);
        }
    }, [pagination.pageSize, appliedMovieSearch, appliedRoomSearch, appliedCinemaSearch]);

    useEffect(() => {
        fetchShowtimes(pagination.currentPage, appliedMovieSearch, appliedRoomSearch, appliedCinemaSearch);
    }, [fetchShowtimes, pagination.currentPage, appliedMovieSearch, appliedRoomSearch, appliedCinemaSearch, isAddShowtimeOpen, isShowtimeInfoOpen]);

    /* --- Event Handlers --- */
    const handleSearchTrigger = () => {
        setAppliedMovieSearch(movieSearchInput);
        setAppliedRoomSearch(roomSearchInput);
        setAppliedCinemaSearch(cinemaSearchInput);
        setPagination(prev => ({ ...prev, currentPage: 1 }));
    };

    const handleRefresh = () => {
        setMovieSearchInput("");
        setRoomSearchInput("");
        setCinemaSearchInput("");
        setAppliedMovieSearch("");
        setAppliedRoomSearch("");
        setAppliedCinemaSearch("");
        if (pagination.currentPage === 1) {
            fetchShowtimes(1, "", "", "");
        } else {
            setPagination(prev => ({ ...prev, currentPage: 1 }));
        }
    };

    const handlePageChange = (newPage) => {
        setPagination(prev => ({ ...prev, currentPage: newPage }));
    };

    const handleShowtimeClick = (id) => {
        setShowtimeIdWasClicked(id);
        setIsShowtimeInfoOpen(true);
    }

    return (
        <div className="flex flex-col min-h-screen">
            <div className="w-full sticky top-0 z-60">
                <HeaderAdmin username="Hong Quan" />
            </div>

            <div className="flex flex-1 relative overflow-hidden bg-[#f2f2f3]">
                {/* Mobile Sidebar Overlay */}
                {isSidebarOpen && (
                    <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setIsSidebarOpen(false)} />
                )}

                <aside className={`
                        bg-[#031428] text-white transition-all duration-300 ease-in-out 
                        ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'} 
                        fixed md:relative z-50 overflow-y-auto flex-none
                    `}>
                    <div className="w-64 h-full"><Sidebar /></div>
                </aside>

                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={Clock} />
                    </div>

                    <AddShowtime isOpen={isAddShowtimeOpen} onClose={() => setIsAddShowtimeOpen(false)} />
                    <ShowtimeInformation isOpen={isShowtimeInfoOpen} onClose={() => setIsShowtimeInfoOpen(false)} id={showtimeIdWasClicked} />

                    <div className="flex-1 overflow-y-auto bg-white rounded-md flex flex-col h-full px-5 py-2 shadow-sm">

                        {/* Enhanced Action Bar with Cinema Search */}
                        <div className="flex-none h-auto min-h-14 py-3 flex flex-wrap items-center sticky top-0 z-20 gap-4 border-b border-gray-100 bg-white">
                            <div className="flex items-center gap-2">
                                <CustomButton title="Tạo suất chiếu" icon={Plus} bgColor="bg-[#4394C4]" hoverColor="hover:bg-[#367da8]" textColor={"white"} onClick={() => setIsAddShowtimeOpen(true)} />
                                <CustomButton title="Refresh" icon={RotateCw} bgColor="bg-[#4dc3f7]" hoverColor="hover:bg-[#3db0e3]" textColor={"white"} onClick={handleRefresh} />
                            </div>

                            {/* Cinema Search Input - New Feature */}
                            <div className="relative flex items-center flex-1 min-w-50 max-w-sm">
                                <div className="absolute left-3 text-gray-400">
                                    <Building2 size={16} />
                                </div>
                                <input
                                    type="text"
                                    placeholder="Tìm theo rạp chiếu..."
                                    value={cinemaSearchInput}
                                    onChange={(e) => setCinemaSearchInput(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && handleSearchTrigger()}
                                    className="w-full pl-10 pr-10 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 transition-all shadow-sm"
                                />
                                <button
                                    onClick={handleSearchTrigger}
                                    className="absolute right-2 p-1.5 bg-blue-50 text-blue-500 rounded-md hover:bg-blue-100"
                                >
                                    <Search size={14} />
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 flex flex-col overflow-y-auto py-2">
                            {/* Table Header */}
                            <div className="grid grid-cols-10 md:grid-cols-12 gap-2 md:gap-4 items-center bg-gray-50 p-3 md:p-4 border-b border-gray-200 text-gray-900 font-bold text-[10px] md:text-[11px] uppercase tracking-wider">
                                <div className="col-span-6 md:col-span-4 flex items-center gap-2">
                                    <span className="shrink-0">Phim</span>
                                    <div className="relative flex items-center flex-1 max-w-40">
                                        <input
                                            type="text"
                                            placeholder="Lọc phim..."
                                            value={movieSearchInput}
                                            onChange={(e) => setMovieSearchInput(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && handleSearchTrigger()}
                                            className="w-full pl-2 pr-6 py-1 text-[10px] font-normal border border-gray-300 rounded focus:outline-none focus:border-blue-400"
                                        />
                                        <Search size={12} className="absolute right-1.5 text-gray-400" />
                                    </div>
                                </div>

                                <div className="hidden md:flex md:col-span-3 items-center gap-2">
                                    <span className="shrink-0">Phòng</span>
                                    <div className="relative flex items-center flex-1 max-w-32">
                                        <input
                                            type="text"
                                            placeholder="Lọc phòng..."
                                            value={roomSearchInput}
                                            onChange={(e) => setRoomSearchInput(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && handleSearchTrigger()}
                                            className="w-full pl-2 pr-6 py-1 text-[10px] font-normal border border-gray-300 rounded focus:outline-none focus:border-blue-400"
                                        />
                                        <Search size={12} className="absolute right-1.5 text-gray-400" />
                                    </div>
                                </div>

                                <div className="hidden md:block md:col-span-3">Thời gian</div>
                                <div className="col-span-4 md:col-span-2 text-right">Phân loại</div>
                            </div>

                            {/* Grouped Content List */}
                            <div className="flex flex-col relative min-h-60">
                                {loading ? (
                                    <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-20">
                                        <RotateCw className="animate-spin text-blue-500" size={32} />
                                    </div>
                                ) : showtimes.length > 0 ? (
                                    showtimes.map((item, index) => {
                                        const currentCinema = item.room?.cinema?.name || "Rạp chưa xác định";
                                        const showHeader = index === 0 || currentCinema !== showtimes[index - 1].room?.cinema?.name;

                                        return (
                                            <React.Fragment key={item.id}>
                                                {showHeader && (
                                                    <div className="sticky top-0 z-10 bg-gray-50/95 backdrop-blur-sm px-3 md:px-4 py-1.5 md:py-2.5 border-y border-gray-100 flex items-center gap-2 mt-4 first:mt-0 shadow-sm">
                                                        <MapPin size={14} className="text-[#4394C4]" />
                                                        <span className="text-[10px] md:text-[11px] font-extrabold text-gray-700 uppercase tracking-widest">
                                                            {currentCinema}
                                                        </span>
                                                    </div>
                                                )}
                                                <ShowtimeListItem
                                                    onClick={() => handleShowtimeClick(item.id)}
                                                    movieName={item.movie?.movieName}
                                                    roomName={item.room?.name}
                                                    startTime={item.startTime}
                                                    endTime={item.endTime}
                                                    format={item.format}
                                                    basePrice={item.basePrice}
                                                />
                                            </React.Fragment>
                                        );
                                    })
                                ) : !loading && (
                                    <div className="p-10 text-center text-gray-500 italic">
                                        Không tìm thấy suất chiếu nào phù hợp
                                    </div>
                                )}
                            </div>
                        </div>

                        <PaginationFooter
                            pagination={pagination}
                            onPageChange={handlePageChange}
                            unitName="suất chiếu"
                        />
                    </div>
                </main>
            </div>
        </div>
    );
}
