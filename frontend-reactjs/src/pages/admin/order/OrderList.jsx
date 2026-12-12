import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import useAdminSidebar from '../../../hooks/useAdminSidebar';
import { ChevronLeft, Menu, RotateCw, Search } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import OrderListItem from '../../../components/admin/table/OrderListItem';
import bookingApi from '../../../services/bookingApi';
import PaginationFooter from '../../../components/admin/navigation/PaginationFooter';
import { ShoppingCart } from 'lucide-react';
import { TicketStatus, TicketStatusLabels } from '../../../enums/ticketStatus';
import CheckinDialog from '../../../components/admin/checkin/CheckinDialog';
import useConfirm from '../../../hooks/useConfirm';
import useNotify from '../../../hooks/useNotification';
import useTicketPrinter from '../../../hooks/useTicketPrinter';

export default function OrderList() {
    const breadcrumbPaths = ["Quản lí đơn hàng", "Danh sách đơn hàng"];

    const [isSidebarOpen, setIsSidebarOpen] = useAdminSidebar();
    const { confirm, ConfirmComponent } = useConfirm();
    const { notify, NotificationComponent } = useNotify();
    const { printTickets, PrintComponent } = useTicketPrinter({ confirm, notify });
    const [checkinOrder, setCheckinOrder] = useState(null); // order row being checked in

    // --- State Management ---
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const [idSearch, setIdSearch] = useState(location.state?.restoreIdSearch || "");
    const [movieSearch, setMovieSearch] = useState(location.state?.restoreMovieSearch || "");

    const [selectedDate, setSelectedDate] = useState(() => {
        const savedDate = localStorage.getItem('ordersListSelectedDate');
        return savedDate || "";
    });

    useEffect(() => {
        if (selectedDate) {
            localStorage.setItem('ordersListSelectedDate', selectedDate);
        } else {
            localStorage.removeItem('ordersListSelectedDate');
        }
    }, [selectedDate]);

    // Pagination state
    const [pagination, setPagination] = useState({
        currentPage: location.state?.restorePage || 1,
        totalPages: 0,
        totalItems: 0,
        pageSize: 10
    });

    const fetchOrders = async (pageToFetch = pagination.currentPage, currentSearchId = idSearch, currentSearchMovie = movieSearch, currentDate = selectedDate) => {
        setLoading(true);
        try {
            const response = await bookingApi.getAllWithFilter(currentDate, currentSearchMovie, currentSearchId, pageToFetch, pagination.pageSize);

            const mappedOrders = response.tickets.map(ticket => {
                const startDate = new Date(ticket.showtime.startTime);
                const endDate = new Date(ticket.showtime.endTime);

                const dateStr = startDate.toLocaleDateString('en-GB');
                const startStr = startDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
                const endStr = endDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

                const bookingDateObj = new Date(ticket.createAt);
                const bookingDateStr = bookingDateObj.toLocaleDateString('en-GB');

                return {
                    id: ticket.orderCode,
                    movieName: ticket.showtime.movie.movieName,
                    showtime: {
                        date: dateStr,
                        start: startStr,
                        end: endStr
                    },
                    roomName: ticket.showtime.room.name,
                    status: TicketStatusLabels[ticket.status] || ticket.status,
                    checkedInAt: ticket.checkedInAt,
                    canCheckIn: ticket.status === TicketStatus.BOOKED && !ticket.checkedInAt,
                    totalPrice: ticket.finalPrice,
                    bookingDate: bookingDateStr
                };
            });

            setOrders(mappedOrders);
            setPagination(prev => ({
                ...prev,
                currentPage: response.currentPage,
                totalPages: response.totalPages,
                totalItems: response.totalItems
            }));
        } catch (error) {
            console.error("Failed to fetch orders:", error);
            setOrders([]);
            setPagination(prev => ({
                ...prev,
                totalPages: 0,
                totalItems: 0
            }));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchOrders(pagination.currentPage, idSearch, movieSearch, selectedDate);
    }, [pagination.currentPage]);

    const handleSearchTrigger = () => {
        if (pagination.currentPage === 1) {
            fetchOrders(1, idSearch, movieSearch, selectedDate);
        } else {
            setPagination(prev => ({ ...prev, currentPage: 1 }));
        }
    };

    const handleRefresh = () => {
        setIdSearch("");
        setMovieSearch("");
        if (pagination.currentPage === 1) {
            fetchOrders(1, "", "", selectedDate);
        } else {
            setPagination(prev => ({ ...prev, currentPage: 1 }));
        }
    };

    const handleOrderClick = (id) => {
        navigate(`/admin/orders/info/${id}`, {
            state: {
                fromPage: pagination.currentPage,
                fromIdSearch: idSearch,
                fromMovieSearch: movieSearch,
            }
        });
    }

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= pagination.totalPages) {
            setPagination(prev => ({ ...prev, currentPage: newPage }));
        }
    };
    return (
        <div className="flex flex-col min-h-screen">
            {NotificationComponent}
            {ConfirmComponent}
            {PrintComponent}
            {checkinOrder && (
                <CheckinDialog
                    orderCode={checkinOrder.id}
                    confirm={confirm}
                    onCheckedIn={() => fetchOrders()}
                    onPrint={(code) => { setCheckinOrder(null); printTickets(code); }}
                    onClose={() => setCheckinOrder(null)}
                />
            )}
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
                        fixed top-16 bottom-0 left-0 md:top-auto md:bottom-auto md:left-auto md:relative z-50 overflow-y-auto flex-none
                    `}>
                    <div className="w-64 h-full"><Sidebar /></div>
                </aside>

                <main className="flex-1 flex flex-col overflow-hidden bg-[#f2f2f3] px-3.5 pb-3.5">
                    {/* Navigation Bar */}
                    <div className="h-11 border-gray-200 sticky top-0 z-10 flex items-center">
                        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-100 transition-colors mr-3 cursor-pointer">
                            {isSidebarOpen ? <ChevronLeft size={20} /> : <Menu size={20} />}
                        </button>
                        <Breadcrumbs paths={breadcrumbPaths} icon={ShoppingCart} />
                    </div>

                    <div className="flex-1 overflow-y-auto bg-[#ffffff] rounded-md flex flex-col h-full px-5 py-2">
                        {/* Action Bar */}
                        <div className="flex-none h-14 flex items-center sticky top-0 z-10 gap-3 border-b border-gray-100 bg-white">
                            <CustomButton title="Refresh" icon={RotateCw} bgColor="bg-[#4dc3f7]" hoverColor="hover:bg-[#3db0e3]" textColor={"white"} onClick={handleRefresh} />

                            <div className="flex items-center gap-2 border-l border-gray-200 pl-3 ml-1">
                                <span className="text-sm text-gray-600 font-medium hidden sm:inline-block">Ngày đặt vé:</span>
                                <input
                                    type="date"
                                    value={selectedDate}
                                    onChange={(e) => setSelectedDate(e.target.value)}
                                    className="px-2 py-1.5 text-sm border border-gray-300 rounded focus:outline-none focus:border-blue-400 text-gray-700"
                                />
                                <button
                                    onClick={handleSearchTrigger}
                                    className="px-3 py-1.5 text-sm bg-blue-500 hover:bg-blue-600 text-white rounded transition-colors font-medium cursor-pointer"
                                >
                                    Lưu
                                </button>
                            </div>
                        </div>

                        {/* Main Content: Movie Table */}
                        <div className="flex-1 flex flex-col overflow-y-auto py-2">
                            {/* Table Header with Search Inputs */}
                            <div className="grid grid-cols-10 md:grid-cols-13 gap-2 md:gap-4 items-center bg-gray-50 p-3 md:p-4 border-b border-gray-200 text-[10px] md:text-[11px] font-bold uppercase tracking-wider text-gray-900">

                                {/* Order ID + Search */}
                                <div className="hidden sm:flex sm:col-span-2 items-center gap-2">
                                    <span className="shrink-0">Mã đơn hàng</span>
                                    <div className="relative flex items-center flex-1 max-w-50">
                                        <input
                                            type="text"
                                            placeholder="Tìm..."
                                            value={idSearch}
                                            onChange={(e) => setIdSearch(e.target.value)}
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

                                {/* Movie Name + Search */}
                                <div className="col-span-4 md:col-span-3 flex items-center gap-2">
                                    <span className="shrink-0">Phim</span>
                                    <div className="relative flex items-center flex-1 max-w-50">
                                        <input
                                            type="text"
                                            placeholder="Tìm..."
                                            value={movieSearch}
                                            onChange={(e) => setMovieSearch(e.target.value)}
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

                                {/* The remaining columns remain the same logic */}
                                <div className="col-span-3 md:col-span-2 ml-5 md:ml-0">Suất chiếu</div>
                                <div className="hidden lg:block lg:col-span-1 text-center">Phòng</div>
                                <div className="hidden md:block md:col-span-2 text-center">Trạng thái</div>
                                <div className="col-span-3 md:col-span-1 text-right">Tổng tiền</div>
                                <div className="hidden xl:block xl:col-span-2 text-right">Ngày đặt</div>
                            </div>

                            {/* List Items */}
                            {loading ? (
                                <div className="absolute inset-0 flex items-center justify-center bg-white/50 z-20">
                                    <RotateCw className="animate-spin text-blue-500" size={32} />
                                </div>
                            ) : orders.length > 0 ? (
                                orders.map((order) => (
                                    <OrderListItem
                                        key={order.id}
                                        orderId={order.id}
                                        movieName={order.movieName}
                                        showtime={order.showtime}
                                        roomName={order.roomName}
                                        status={order.status}
                                        checkedInAt={order.checkedInAt}
                                        onCheckin={order.canCheckIn ? () => setCheckinOrder(order) : null}
                                        totalPrice={order.totalPrice}
                                        bookingDate={order.bookingDate}
                                        onClick={() => handleOrderClick(order.id)}
                                    />
                                ))
                            ) : (
                                <div className="p-10 text-center text-gray-500 italic">
                                    Không tìm thấy đơn hàng nào phù hợp
                                </div>
                            )}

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
