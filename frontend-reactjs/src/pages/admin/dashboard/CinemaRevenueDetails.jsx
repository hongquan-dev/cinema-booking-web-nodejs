import { useState, useEffect } from 'react';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import { ChevronLeft, Menu, LayoutDashboard, RotateCw, FileDown } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import useNotification from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';
import { BarChartComponent } from '../../../components/admin/common/DashboardCharts';
import RevenueTable from '../../../components/admin/table/RevenueTable';
import dashboardApi from '../../../services/dashboardApi';
import * as XLSX from 'xlsx';

export default function CinemaRevenueDetails() {
    const breadcrumbPaths = ["Tổng quan", "Doanh thu theo rạp"];

    // Sidebar state
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });
    useEffect(() => {
        localStorage.setItem('isSidebarOpen', JSON.stringify(isSidebarOpen));
    }, [isSidebarOpen]);

    // List state
    const [cinemaRevenueList, setCinemaRevenueList] = useState([]);
    const [cinemaPagination, setCinemaPagination] = useState({
        currentPage: 1,
        totalPages: 0,
        totalItems: 0,
        pageSize: 5
    });

    const { notify, NotificationComponent } = useNotification();
    const { ConfirmComponent } = useConfirm();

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
            console.error("Error fetching cinema revenue data:", error);
        }
    };

    useEffect(() => {
        fetchCinemaRevenue(cinemaPagination.currentPage);
    }, [cinemaPagination.currentPage]);

    const ticketChartData = cinemaRevenueList.map(item => ({
        name: item.cinemaName,
        tickets: item.totalTickets
    }));

    const revenueChartData = cinemaRevenueList.map(item => ({
        name: item.cinemaName,
        revenue: item.totalRevenue
    }));

    const exportToExcel = async () => {
        try {
            const res = await dashboardApi.getCinemaRevenueReport(1, 100);

            const dataToExport = res.data.map(item => ({
                "Tên rạp": item.cinemaName,
                "Tổng vé": item.totalTickets,
                "Doanh thu": item.totalRevenue
            }));

            const worksheet = XLSX.utils.json_to_sheet(dataToExport);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "Doanh thu rạp");

            XLSX.writeFile(workbook, "Bao_Cao_Doanh_Thu_Rap.xlsx");
        } catch (error) {
            console.error("Error exporting data:", error);
            notify("Lỗi", "Có lỗi xảy ra khi xuất báo cáo", "error");
        }
    };

    return (
        <div className="flex flex-col min-h-screen">
            {NotificationComponent}
            {ConfirmComponent}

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
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={LayoutDashboard} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2">
                        {/* Action Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-200 bg-white">
                            <CustomButton title="Load dữ liệu" icon={RotateCw} bgColor="bg-[#4dc3f7]" hoverColor="hover:bg-[#3db0e3]" textColor="white" onClick={() => fetchCinemaRevenue(1)} />
                            <CustomButton title="Xuất báo cáo" icon={FileDown} bgColor="bg-green-500" hoverColor="hover:bg-green-600" textColor="white" onClick={exportToExcel} />
                        </div>

                        <div className="flex-1 overflow-y-auto mt-4 space-y-6 pb-6">
                            {/* Row 1: Charts */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                <div className="bg-white p-4 rounded-lg border border-gray-300 shadow-sm">
                                    <h3 className="text-sm md:text-base font-semibold mb-3">Top rạp theo tổng vé</h3>
                                    <BarChartComponent data={ticketChartData} dataKey="tickets" color="#88d8f7" />
                                </div>
                                <div className="bg-white p-4 rounded-lg border border-gray-300 shadow-sm">
                                    <h3 className="text-sm md:text-base font-semibold mb-3">Top rạp theo doanh thu</h3>
                                    <BarChartComponent data={revenueChartData} dataKey="revenue" color="#f9b4ca" />
                                </div>
                            </div>

                            {/* Row 2: Table */}
                            <div className="grid grid-cols-1">
                                <RevenueTable
                                    title="Chi tiết doanh thu theo rạp"
                                    header="Rạp chiếu"
                                    showViewAll={false}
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
                    </div>
                </main>
            </div>
        </div>
    );
}