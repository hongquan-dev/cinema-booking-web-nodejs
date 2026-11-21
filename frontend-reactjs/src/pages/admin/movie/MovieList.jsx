import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import { ChevronLeft, Plus, Film, Menu, RotateCw, Search } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import MovieListItem from '../../../components/admin/table/MovieListItem';
import movieApi from '../../../services/movieApi';
import { MovieModel } from '../../../models/Movie';
import PaginationFooter from '../../../components/admin/navigation/PaginationFooter';

export default function MovieList() {
    const breadcrumbPaths = ["Quản lí phim", "Danh sách phim"];

    // Sidebar state
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });
    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    // --- State Management ---
    const [movies, setMovies] = useState([]);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();


    // Pagination state
    const [pagination, setPagination] = useState({
        currentPage: location.state?.restorePage || 1,
        totalPages: 0,
        totalItems: 0,
        pageSize: 10
    });

    // Search state: separate typing value and actual filter value
    const [searchInput, setSearchInput] = useState(location.state?.restoreSearchInput || "");
    const [currentSearch, setCurrentSearch] = useState(location.state?.restoreSearch || "");

    const fetchMovies = async (page, search = "") => {
        setLoading(true);
        try {
            const response = await movieApi.getAll(page, pagination.pageSize, search);

            const movieModels = response.movies.map(item => new MovieModel(item));

            setMovies(movieModels);
            setPagination(prev => ({
                ...prev,
                currentPage: response.currentPage,
                totalPages: response.totalPages,
                totalItems: response.totalItems
            }));
        } catch (error) {
            console.error("Error fetching movies:", error);
        } finally {
            setLoading(false);
        }
    };

    // Trigger fetch when page or search keyword changes
    useEffect(() => {
        fetchMovies(pagination.currentPage, currentSearch);
    }, [pagination.currentPage, currentSearch]);

    // Trigger search only when clicking icon or pressing Enter
    const handleSearchTrigger = () => {
        setCurrentSearch(searchInput);
        setPagination(prev => ({ ...prev, currentPage: 1 }));
    };

    const handleRefresh = () => {
        setSearchInput("");
        setCurrentSearch("");
        if (pagination.currentPage === 1) {
            fetchMovies(1, "");
        } else {
            setPagination(prev => ({ ...prev, currentPage: 1 }));
        }
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= pagination.totalPages) {
            setPagination(prev => ({ ...prev, currentPage: newPage }));
        }
    };

    const handleMovieClick = (movieId) => {
        navigate(`/admin/movies/info/${movieId}`, {
            state: {
                fromPage: pagination.currentPage,
                fromSearch: currentSearch,
                fromSearchInput: searchInput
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
                        <Breadcrumbs paths={breadcrumbPaths} icon={Film} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2">
                        {/* Action Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-100 bg-white">
                            <CustomButton title="Tạo phim" icon={Plus} bgColor="bg-[#4394C4]" hoverColor="hover:bg-[#367da8]" textColor={"white"} onClick={() => { navigate("/admin/movies/add") }} />
                            <CustomButton title="Refresh" icon={RotateCw} bgColor="bg-[#4dc3f7]" hoverColor="hover:bg-[#3db0e3]" textColor={"white"} onClick={handleRefresh} />
                        </div>

                        {/* Main Content: Movie Table */}
                        <div className="flex-1 flex flex-col overflow-y-auto py-2">
                            {/* Table Header */}
                            <div className="grid grid-cols-10 md:grid-cols-12 gap-2 md:gap-4 items-center bg-gray-50 p-3 md:p-4 border-b border-gray-200 text-gray-900 font-bold text-[10px] md:text-[11px] uppercase tracking-wider">

                                {/* Header: Movie Name & Search Input */}
                                <div className="col-span-7 md:col-span-3 flex items-center gap-2">
                                    <span className="shrink-0">Tên phim</span>
                                    <div className="relative flex items-center flex-1 max-w-50">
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
                                            <Search size={14} className="text-gray-400 hover:text-blue-500" />
                                        </button>
                                    </div>
                                </div>

                                <div className="hidden md:flex md:col-span-1 items-center gap-0.5">
                                    Năm
                                </div>
                                <div className="hidden lg:block lg:col-span-3">Thể loại</div>
                                <div className="col-span-3 md:col-span-2 text-right md:text-center">Lịch chiếu</div>
                                <div className="hidden xl:flex xl:col-span-1">Trạng thái</div>
                                <div className="hidden 2xl:flex 2xl:col-span-2 justify-end items-center">
                                    <span>Ngày tạo</span>
                                </div>
                            </div>

                            {/* Table Body */}
                            <div className="flex flex-col relative min-h-50">
                                {loading ? (
                                    <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-20">
                                        <RotateCw className="animate-spin text-blue-500" size={32} />
                                    </div>
                                ) : movies.length > 0 ? (
                                    movies.map((movie) => (
                                        <MovieListItem
                                            onClick={() => handleMovieClick(movie.id)}
                                            key={movie.id}
                                            movieName={movie.movieName}
                                            releaseYear={movie.releaseDate ? movie.releaseDate.split('-')[0] : "N/A"}
                                            genres={movie.selectedGenres}
                                            schedule={movie.releaseDate}
                                            status="Công khai"
                                            createdAt={movie.createdAt?.toLocaleDateString('vi-VN')}
                                        />
                                    ))
                                ) : (
                                    <div className="p-10 text-center text-gray-500 italic">
                                        Không tìm thấy phim nào phù hợp
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Bottom: Pagination area */}
                        <PaginationFooter
                            pagination={pagination}
                            onPageChange={handlePageChange}
                            unitName="phim"
                        />
                    </div>
                </main>
            </div>
        </div>
    );
}
