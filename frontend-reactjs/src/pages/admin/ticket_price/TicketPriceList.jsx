import { useState, useEffect } from 'react';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import { ChevronLeft, Plus, Menu, RotateCw, Ticket } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import TicketPriceListItem from '../../../components/admin/table/TicketPriceListItem';
import ticketPriceApi from '../../../services/ticketPriceApi';
import { TicketPriceModel } from '../../../models/TicketPrice';
import PaginationFooter from '../../../components/admin/navigation/PaginationFooter';
import useConfirm from '../../../hooks/useConfirm';
import useNotification from '../../../hooks/useNotification';
import AddTicketPrice from './AddTicketPrice';
import EditTicketPrice from './EditTicketPrice';

export default function TicketPriceList() {
    const breadcrumbPaths = ["Quản lí giá vé", "Danh sách giá vé"];

    // --- State Management ---
    const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
        const saved = localStorage.getItem('isSidebarOpen');
        return saved !== null ? JSON.parse(saved) : false;
    });

    const [prices, setPrices] = useState([]);
    const [loading, setLoading] = useState(false);
    const [isError, setIsError] = useState(false);
    const [pagination, setPagination] = useState({
        currentPage: 1,
        totalPages: 0,
        totalItems: 0,
        pageSize: 10
    });

    const [isAddTicketPriceOpen, setIsAddTicketPriceOpen] = useState(false);
    const [isEditTicketPriceOpen, setIsEditTicketPriceOpen] = useState(false);
    const [selectedPrice, setSelectedPrice] = useState(null);

    // --- Hooks for Dialogs ---
    const { confirm, ConfirmComponent } = useConfirm();
    const { notify, NotificationComponent } = useNotification();

    const handleEdit = (item) => {
        setSelectedPrice(item);
        setIsEditTicketPriceOpen(true);
    };

    const fetchPrices = async (page) => {
        setLoading(true);
        try {
            const response = await ticketPriceApi.getAll(page, pagination.pageSize);
            const priceModels = response.data.map(item => new TicketPriceModel(item));

            setPrices(priceModels);
            setPagination(prev => ({
                ...prev,
                currentPage: response.currentPage,
                totalPages: response.totalPages,
                totalItems: response.totalItems
            }));
            setIsError(false);
        } catch (error) {
            console.error("Error fetching ticket prices:", error);
            setIsError(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchPrices(pagination.currentPage);
    }, [pagination.currentPage]);

    // --- Event Handlers ---
    const handleRefresh = () => {
        if (pagination.currentPage === 1) {
            fetchPrices(1);
        } else {
            setPagination(prev => ({ ...prev, currentPage: 1 }));
        }
    };

    const handleRefreshCurrent = () => {
        fetchPrices(pagination.currentPage);
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= pagination.totalPages) {
            setPagination(prev => ({ ...prev, currentPage: newPage }));
        }
    };

    const handleDelete = async (id) => {
        try {
            const isConfirmed = await confirm(
                "Xác nhận xóa",
                "Bạn có chắc chắn muốn xóa cấu hình giá vé này không?",
                "danger"
            );

            if (isConfirmed) {
                await ticketPriceApi.delete(id);
                await notify('Thành công', 'Đã xóa cấu hình giá vé', 'success');

                if (prices.length === 1 && pagination.currentPage > 1) {
                    setPagination(prev => ({ ...prev, currentPage: prev.currentPage - 1 }));
                } else {
                    handleRefreshCurrent();
                }
            }
        } catch (error) {
            console.error("Error deleting ticket price:", error);
            notify('Lỗi', 'Không thể xóa cấu hình giá vé', 'error');
        }
    };

    return (
        <div className="flex flex-col min-h-screen">
            {ConfirmComponent}
            {NotificationComponent}

            <AddTicketPrice isOpen={isAddTicketPriceOpen} onClose={() => setIsAddTicketPriceOpen(false)} onSuccess={handleRefresh} />
            <EditTicketPrice isOpen={isEditTicketPriceOpen} onClose={() => setIsEditTicketPriceOpen(false)} ticketPriceData={selectedPrice} onSuccess={handleRefreshCurrent} />

            <div className="w-full sticky top-0 z-60">
                <HeaderAdmin username="Hong Quan" />
            </div>

            <div className="flex flex-1 relative overflow-hidden bg-[#f2f2f3]">
                {/* Mobile Backdrop */}
                {isSidebarOpen && (
                    <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setIsSidebarOpen(false)} />
                )}

                {/* Sidebar Navigation */}
                <aside className={`bg-[#031428] text-white transition-all duration-300 ease-in-out 
                        ${isSidebarOpen ? 'w-64 translate-x-0' : 'w-0 -translate-x-full md:translate-x-0'} 
                        fixed md:relative z-50 overflow-y-auto flex-none`}>
                    <div className="w-64 h-full"><Sidebar /></div>
                </aside>

                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">
                    {/* Top Bar with Sidebar Toggle & Breadcrumbs */}
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={Ticket} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2">
                        {/* Action Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-100 bg-white">
                            <CustomButton
                                title="Thêm giá vé"
                                icon={Plus}
                                bgColor="bg-[#4394C4]"
                                hoverColor="hover:bg-[#367da8]"
                                textColor={"white"}
                                onClick={() => setIsAddTicketPriceOpen(true)}
                                disabled={loading || isError}
                            />
                            <CustomButton
                                title="Làm mới"
                                icon={RotateCw}
                                bgColor="bg-[#4dc3f7]"
                                hoverColor="hover:bg-[#3db0e3]"
                                textColor={"white"}
                                onClick={handleRefresh}
                            />
                        </div>

                        <div className="flex-1 flex flex-col mt-3 overflow-hidden">
                            {/* Table Header */}
                            <div className="grid grid-cols-12 gap-2 md:gap-4 items-center bg-gray-50 p-3 md:p-4 border-b border-gray-200 text-gray-900 font-bold text-[10px] md:text-[11px] uppercase tracking-wider sticky top-0 z-10">
                                <div className="col-span-6 sm:col-span-4 md:col-span-3">Loại ghế / Định dạng</div>
                                <div className="hidden md:block md:col-span-2">Loại ngày</div>
                                <div className="hidden md:block md:col-span-3">Khoảng thời gian</div>
                                <div className="hidden lg:block lg:col-span-2">Đối tượng</div>
                                <div className="col-span-3 sm:col-span-2 md:col-span-2 lg:col-span-1 text-right">Giá vé</div>
                                <div className="col-span-3 sm:col-span-2 md:col-span-2 lg:col-span-1 text-right">Thao tác</div>
                            </div>

                            {/* Table Body */}
                            <div className="flex flex-col relative min-h-50 flex-1 overflow-y-auto">
                                {loading ? (
                                    <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-20">
                                        <RotateCw className="animate-spin text-blue-500" size={32} />
                                    </div>
                                ) : prices.length > 0 ? (
                                    prices.map((item) => (
                                        <TicketPriceListItem
                                            key={item.id}
                                            seatType={item.seatType}
                                            movieFormat={item.movieFormat}
                                            dayType={item.dayType}
                                            timeRange={`${item.startRange} - ${item.endRange}`}
                                            customerType={item.customerType}
                                            price={item.ticketPrice}
                                            onEdit={() => handleEdit(item)}
                                            onDelete={() => handleDelete(item.id)}
                                        />
                                    ))
                                ) : (
                                    <div className="p-10 text-center text-gray-500 italic">
                                        Không tìm thấy giá vé nào phù hợp
                                    </div>

                                )}
                            </div>
                        </div>

                        {/* Pagination Footer */}
                        <PaginationFooter
                            pagination={pagination}
                            onPageChange={handlePageChange}
                            unitName="cấu hình"
                        />
                    </div>
                </main>
            </div>
        </div>
    );
}
