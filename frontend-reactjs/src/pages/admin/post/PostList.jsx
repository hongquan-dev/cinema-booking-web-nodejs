import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import { ChevronLeft, Plus, FileText, Menu, RotateCw, Search } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import PostListItem from '../../../components/admin/table/PostListItem';
import postApi from '../../../services/postApi';
import PaginationFooter from '../../../components/admin/navigation/PaginationFooter';
import { PostCategory, PostCategoryLabels, PostStatus, PostStatusLabels } from '../../../enums/postEnum';
import TableSelect from '../../../components/admin/input/TableSelect';

export default function PostList() {
    const breadcrumbPaths = ["Quản lí bài viết", "Danh sách bài viết"];
    const navigate = useNavigate();

    // --- UI State ---
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });

    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);


    const location = useLocation();
    const restoreState = location.state || {};

    // --- Data & Filter State ---
    const [posts, setPosts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [isError, setIsError] = useState(false);
    const [pagination, setPagination] = useState({
        currentPage: restoreState.restorePage || 1,
        totalPages: 0,
        totalItems: 0,
        pageSize: 10
    });

    // Filtering states: search (text), status (enum), category (enum)
    const [filters, setFilters] = useState({
        search: restoreState.restoreSearchInput || "",
        status: restoreState.restoreStatusInput || "",
        category: restoreState.restoreCategoryInput || ""
    });
    const [activeFilters, setActiveFilters] = useState({
        search: restoreState.restoreSearch || "",
        status: restoreState.restoreStatus || "",
        category: restoreState.restoreCategory || ""
    });

    // Fetch data from API based on current page and filters
    const fetchPosts = async (page, currentFilters) => {
        setLoading(true);
        try {
            const response = await postApi.getAll(
                page,
                pagination.pageSize,
                currentFilters.search,
                currentFilters.status,
                currentFilters.category
            );
            setPosts(response.posts);
            setPagination(prev => ({
                ...prev,
                currentPage: response.currentPage,
                totalPages: response.totalPages,
                totalItems: response.totalItems
            }));
            setIsError(false);
        } catch (error) {
            setIsError(true);
            console.error("Error fetching posts:", error);
        } finally {
            setLoading(false);
        }
    };

    // Effect triggers when page or active filters change
    useEffect(() => {
        fetchPosts(pagination.currentPage, activeFilters);
    }, [pagination.currentPage, activeFilters]);

    // Apply filters and reset to page 1
    const handleSearchTrigger = () => {
        setActiveFilters({ ...filters });
        setPagination(prev => ({ ...prev, currentPage: 1 }));
    };

    // Reset all filters to default
    const handleRefresh = () => {
        const reset = { search: "", status: "", category: "" };
        setFilters(reset);
        setActiveFilters(reset);
        setPagination(prev => ({ ...prev, currentPage: 1 }));
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= pagination.totalPages) {
            setPagination(prev => ({ ...prev, currentPage: newPage }));
        }
    };

    return (
        <div className="flex flex-col min-h-screen">
            <div className="w-full sticky top-0 z-60">
                <HeaderAdmin username="Admin" />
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

                <main className="flex-1 flex flex-col overflow-hidden px-3.5 pb-3.5">
                    {/* Navigation Top Bar */}
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={FileText} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-white rounded-md flex flex-col h-full px-5 py-2">
                        {/* Primary Action Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-100 bg-white">
                            <CustomButton title="Tạo bài viết" icon={Plus} bgColor="bg-[#4394C4]" hoverColor="hover:bg-[#367da8]" textColor="white" onClick={() => navigate("/admin/posts/add")} disabled={isError} />
                            <CustomButton title="Refresh" icon={RotateCw} bgColor="bg-[#4dc3f7]" hoverColor="hover:bg-[#3db0e3]" textColor="white" onClick={handleRefresh} />
                        </div>

                        {/* Table Content */}
                        <div className="flex-1 flex flex-col overflow-y-auto py-2">
                            {/* Table Header with Inline Filters */}
                            <div className="grid grid-cols-12 gap-2 md:gap-4 items-center bg-gray-50 p-3 md:p-4 border-b border-gray-200 text-gray-900 text-[10px] md:text-[11px] tracking-wider">

                                {/* Title Column: Always visible (Mobile: 7 cols) */}
                                <div className="col-span-7 md:col-span-4 lg:col-span-3 flex items-center gap-2">
                                    <span className="inline shrink-0 font-bold uppercase">Tiêu đề</span>
                                    <div className="relative flex items-center max-w-50 min-w-[80px]">
                                        <input
                                            type="text" placeholder="Tìm..."
                                            value={filters.search}
                                            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                                            onKeyDown={(e) => e.key === 'Enter' && handleSearchTrigger()}
                                            className="w-full pl-1.5 pr-1.5 py-1 text-[12px] font-normal border border-gray-300 rounded focus:outline-none focus:border-blue-400 normal-case"
                                        />
                                        <Search size={14} className="absolute right-1.5 text-gray-400 cursor-pointer" onClick={handleSearchTrigger} />
                                    </div>
                                </div>

                                {/* Description: Hidden on Tablet & Mobile */}
                                <div className="hidden lg:block lg:col-span-3 font-bold uppercase">Mô tả ngắn</div>

                                {/* Category: Hidden on Mobile */}
                                <div className="hidden md:flex md:col-span-3 lg:col-span-3 items-center gap-2 max-w-60">
                                    <TableSelect
                                        label="Danh mục"
                                        placeholder="Tất cả danh mục"
                                        value={filters.category}
                                        options={Object.values(PostCategory)}
                                        optionsLabels={PostCategoryLabels}
                                        onChange={(val) => {
                                            setFilters({ ...filters, category: val });
                                            setActiveFilters(prev => ({ ...prev, category: val }));
                                            setPagination(prev => ({ ...prev, currentPage: 1 }));
                                        }}
                                    />
                                </div>

                                {/* Status Column: Always visible (Mobile: 5 cols) */}
                                <div className="col-span-5 md:col-span-2 flex items-center gap-2 justify-end md:justify-start max-w-60">
                                    <TableSelect
                                        label="Trạng thái"
                                        placeholder="Tất cả"
                                        value={filters.status}
                                        options={Object.values(PostStatus)}
                                        optionsLabels={PostStatusLabels}
                                        onChange={(val) => {
                                            setFilters({ ...filters, status: val });
                                            setActiveFilters(prev => ({ ...prev, status: val }));
                                            setPagination(prev => ({ ...prev, currentPage: 1 }));
                                        }}
                                    />
                                </div>

                                {/* Created Date: Hidden on Tablet & Mobile */}
                                <div className="hidden xl:flex xl:col-span-1 justify-end font-bold uppercase">Ngày tạo</div>
                            </div>

                            {/* Dynamic Table Body */}
                            <div className="flex flex-col relative min-h-50">
                                {loading ? (
                                    <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-20">
                                        <RotateCw className="animate-spin text-blue-500" size={32} />
                                    </div>
                                ) : posts.length > 0 ? (
                                    posts.map((post) => (
                                        <PostListItem
                                            key={post.id}
                                            onClick={() => navigate(`/admin/posts/info/${post.id}`, {
                                                state: {
                                                    restorePage: pagination.currentPage,
                                                    restoreSearch: activeFilters.search,
                                                    restoreStatus: activeFilters.status,
                                                    restoreCategory: activeFilters.category,
                                                    restoreSearchInput: filters.search,
                                                    restoreStatusInput: filters.status,
                                                    restoreCategoryInput: filters.category
                                                }
                                            })}
                                            title={post.title}
                                            description={post.description}
                                            category={post.category}
                                            status={post.status}
                                            createdAt={new Date(post.createdAt).toLocaleDateString('vi-VN')}
                                        />
                                    ))
                                ) : (
                                    <div className="p-10 text-center text-gray-500 italic">
                                        Không tìm thấy bài viết nào phù hợp
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Footer Pagination */}
                        <PaginationFooter pagination={pagination} onPageChange={handlePageChange} unitName="bài viết" />
                    </div>
                </main>
            </div>
        </div>
    );
}
