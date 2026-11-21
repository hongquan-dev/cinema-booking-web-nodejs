import { useState, useEffect } from 'react';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import { ChevronLeft, Menu, LayoutDashboard } from 'lucide-react';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import { BarChartComponent, LineChartComponent } from '../../../components/admin/common/DashboardCharts';
import dashboardApi from '../../../services/dashboardApi';
import RevenueTable from '../../../components/admin/table/RevenueTable';
import { useNavigate } from 'react-router-dom';

export default function DashboardOverview() {
    const navigate = useNavigate();
    const breadcrumbPaths = ["Bảng điều khiển", "Tổng quan"];
    // Sidebar state
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });
    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    // Date state
    const getTodayString = () => {
        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        const day = String(today.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const [selectedDate, setSelectedDate] = useState(() => {
        return localStorage.getItem('dashboardSelectedDate') || getTodayString();
    });
    const [inputDate, setInputDate] = useState(selectedDate);

    const handleSaveDate = () => {
        setSelectedDate(inputDate);
    };

    useEffect(() => {
        if (selectedDate) {
            localStorage.setItem('dashboardSelectedDate', selectedDate);
        }
    }, [selectedDate]);

    // Data states
    const [dailyRevenue, setDailyRevenue] = useState(0);
    const [newUsersCount, setNewUsersCount] = useState(0);
    const [totalTicketsCount, setTotalTicketsCount] = useState(0);
    const [totalRevenue, setTotalRevenue] = useState(0);
    const [movieRevenueList, setMovieRevenueList] = useState([]);
    const [cinemaRevenueList, setCinemaRevenueList] = useState([]);
    const [monthlyChartData, setMonthlyChartData] = useState([]);
    const [loading, setLoading] = useState(false);

    // Pagination states
    const [moviePagination, setMoviePagination] = useState({
        currentPage: 1,
        totalPages: 0,
        totalItems: 0,
        pageSize: 5
    });

    const [cinemaPagination, setCinemaPagination] = useState({
        currentPage: 1,
        totalPages: 0,
        totalItems: 0,
        pageSize: 5
    });

    useEffect(() => {
        const fetchDashboardData = async () => {
            setLoading(true);

            const dateObj = new Date(selectedDate);
            const year = dateObj.getFullYear();
            const month = dateObj.getMonth();

            const startDate = `${year}-${String(month + 1).padStart(2, '0')}-01`;
            const lastDay = new Date(year, month + 1, 0).getDate();
            const endDate = `${year}-${String(month + 1).padStart(2, '0')}-${lastDay}`;
            try {
                const [revenueRes, usersRes, totalTicketsRes, totalRevenueRes] = await Promise.all([
                    dashboardApi.getDailyRevenue(selectedDate),
                    dashboardApi.getNewUsersCount(startDate, endDate),
                    dashboardApi.getTotalTicketsCount(startDate, endDate),
                    dashboardApi.getTotalRevenueCount(startDate, endDate)
                ]);

                setDailyRevenue(revenueRes.totalRevenue);
                setNewUsersCount(usersRes.newUsersCount);
                setTotalTicketsCount(totalTicketsRes.totalTickets);
                setTotalRevenue(totalRevenueRes.totalRevenue);
            } catch (error) {
                console.error("Error fetching dashboard data:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchDashboardData();
        fetchMonthlyRevenue();
    }, [selectedDate]);

    const fetchMonthlyRevenue = async () => {
        const year = new Date(selectedDate).getFullYear();
        try {
            const res = await dashboardApi.getCinemaRevenueByMonthRange(`${year}-01`, `${year}-12`);

            const mergedData = {};
            res.data.forEach(item => {
                const month = item.monthYear;
                if (!mergedData[month]) mergedData[month] = 0;
                mergedData[month] += item.totalRevenue;
            });
            const fullData = [];
            for (let i = 1; i <= 12; i++) {
                const monthStr = `${String(i).padStart(2, '0')}/${year}`;
                fullData.push({
                    month: monthStr,
                    revenue: mergedData[monthStr] || 0
                });
            }
            setMonthlyChartData(fullData);
        } catch (error) {
            console.error("Error fetching monthly revenue:", error);
        }
    };

    const fetchMovieRevenue = async (page) => {
        try {
            const res = await dashboardApi.getMovieRevenueReport(page, moviePagination.pageSize);
            setMovieRevenueList(res.data);
            setMoviePagination(prev => ({
                ...prev,
                currentPage: res.currentPage,
                totalPages: res.totalPages,
                totalItems: res.totalItems
            }));
        } catch (error) {
            console.error("Error fetching movie revenue:", error);
        }
    };

    const chartData = movieRevenueList.map(item => ({
        name: item.movieName,
        views: item.totalTickets
    }));

    const fetchCinemaRevenue = async (page) => {
        try {
            const res = await dashboardApi.getCinemaRevenueReport(page, cinemaPagination.pageSize);
            setCinemaRevenueList(res.data);
            setCinemaPagination(prev => ({
                ...prev,
                currentPage: res.currentPage,
                totalPages: res.totalPages,
                totalItems: res.totalItems
            }));
        } catch (error) {
            console.error("Error fetching cinema revenue:", error);
        }
    };

    useEffect(() => {
        fetchMovieRevenue(moviePagination.currentPage);
    }, [moviePagination.currentPage]);

    useEffect(() => {
        fetchCinemaRevenue(cinemaPagination.currentPage);
    }, [cinemaPagination.currentPage]);


    const formatDayMonthYear = (dateString) => {
        if (!dateString) return "";
        const date = new Date(dateString);
        return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
    };

    const formatMonthYear = (dateString) => {
        if (!dateString) return "";
        const date = new Date(dateString);
        return `T${date.getMonth() + 1}/${date.getFullYear()}`;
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
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={LayoutDashboard} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-6">
                        {/* Date Picker */}
                        <div className="mb-4 flex items-center justify-start">
                            <label htmlFor="dashboard-date" className="hidden md:block mr-2 text-md font-medium text-gray-700">Chọn thời gian:</label>
                            <input
                                type="date"
                                id="dashboard-date"
                                className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mr-2"
                                value={inputDate}
                                onChange={(e) => setInputDate(e.target.value)}
                            />
                            <button
                                onClick={handleSaveDate}
                                className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-1.5 rounded-md text-sm font-medium transition-colors cursor-pointer"
                            >
                                Lưu
                            </button>
                        </div>

                        {/* Stats Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 md:gap-4 mb-3 md:mb-6">
                            {[
                                {
                                    l: `Doanh thu trong ngày (${formatDayMonthYear(selectedDate)})`,
                                    v: loading ? "Đang tải..." : dailyRevenue.toLocaleString('vi-VN'),
                                    c: "blue"
                                },
                                {
                                    l: `Khách hàng mới (${formatMonthYear(selectedDate)})`,
                                    v: loading ? "Đang tải..." : newUsersCount,
                                    c: "green"
                                },
                                {
                                    l: `Tổng vé bán ra (${formatMonthYear(selectedDate)})`,
                                    v: loading ? "Đang tải..." : totalTicketsCount,
                                    c: "yellow"
                                },
                                {
                                    l: `Tổng doanh thu (${formatMonthYear(selectedDate)})`,
                                    v: loading ? "Đang tải..." : totalRevenue.toLocaleString('vi-VN'),
                                    c: "red"
                                }
                            ].map((s, i) => (
                                <div key={i} className="bg-white py-3 px-4 md:p-4 rounded-sm border-2" style={{ borderColor: `var(--color-${s.c}-500)` }}>
                                    <p className="text-gray-500 text-xs md:text-sm font-medium"> {s.l} </p>
                                    <p className="text-base md:text-xl font-semibold"> {s.v} </p>
                                </div>
                            ))}
                        </div>

                        {/* Charts Row */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-6 mb-3 md:mb-6">
                            <div className="bg-white p-4 rounded-lg border border-gray-300 shadow-sm">
                                <h3 className="text-sm md:text-base font-semibold mb-3">Top phim xem nhiều nhất</h3>
                                <BarChartComponent data={chartData} />
                            </div>
                            <div className="bg-white p-4 rounded-lg border border-gray-300 shadow-sm">
                                <h3 className="text-sm md:text-base font-semibold mb-3">Doanh thu theo tháng</h3>
                                <LineChartComponent data={monthlyChartData} />
                            </div>
                        </div>

                        {/* Tables Row */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-6 mb-6" >
                            <RevenueTable
                                title="Doanh thu theo phim"
                                header="Tên phim"
                                showViewAll={true}
                                onClick={() => navigate('/admin/dashboard/movies-revenue')}
                                data={movieRevenueList.map(item => ({
                                    name: item.movieName,
                                    tickets: item.totalTickets,
                                    revenue: item.totalRevenue.toLocaleString('vi-VN')
                                }))}
                                pagination={moviePagination}
                                setPagination={setMoviePagination}
                            />
                            <RevenueTable
                                title="Doanh thu theo rạp"
                                header="Rạp chiếu"
                                showViewAll={true}
                                onClick={() => navigate('/admin/dashboard/cinemas-revenue')}
                                data={cinemaRevenueList.map(item => ({
                                    name: item.cinemaName,
                                    tickets: item.totalTickets,
                                    revenue: item.totalRevenue.toLocaleString('vi-VN')
                                }))}
                                pagination={cinemaPagination}
                                setPagination={setCinemaPagination}
                            />
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
