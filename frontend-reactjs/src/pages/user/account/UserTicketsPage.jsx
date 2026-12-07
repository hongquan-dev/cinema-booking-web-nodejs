import { useState, useEffect } from 'react';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import { Ticket, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { TicketStatus } from '../../../enums/ticketStatus';
import bookingApi from '../../../services/bookingApi';
import useNotification from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';
import TicketCard from '../../../components/user/card/TicketCard';
import TicketDetailModal from '../../../components/user/card/TicketDetailModal';
import { generateTicketDocx } from '../../../utils/exportDocx';
import { getErrorMessage } from '../../../utils/errorMessage';

const UserTicketsPage = () => {
    const [currentPage, setCurrentPage] = useState(1);
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(false);
    const [totalPages, setTotalPages] = useState(0);
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const { notify, NotificationComponent } = useNotification();
    const { confirm, ConfirmComponent } = useConfirm();
    const itemsPerPage = 5;

    useEffect(() => {
        const fetchUserTickets = async () => {
            const userId = localStorage.getItem('userId');
            if (!userId) {
                setLoading(false);
                return;
            }
            setLoading(true);
            try {
                const response = await bookingApi.getUserTickets(currentPage, itemsPerPage);

                if (response.tickets && Array.isArray(response.tickets)) {
                    const formattedTickets = response.tickets.map(ticket => {
                        const startDate = new Date(ticket.showtime.startTime);
                        const endDate = new Date(ticket.showtime.endTime);
                        return {
                            id: ticket.orderCode,
                            movieName: ticket.showtime.movie.movieName,
                            ageRating: ticket.showtime.movie.ageRating,
                            roomName: ticket.showtime.room.name,
                            showDate: startDate.toLocaleDateString('en-GB'),
                            startTime: startDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                            endTime: endDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                            seats: ticket.seat.seatNumber,
                            seatType: ticket.seat.seatType,
                            price: new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(ticket.finalPrice),
                            status: ticket.status,
                            createdAt: new Date(ticket.createAt).getTime()
                        };
                    });

                    setOrders(formattedTickets);
                    setTotalPages(Math.ceil(response.totalItems / itemsPerPage));
                } else {
                    setOrders([]);
                    setTotalPages(0);
                }
            } catch (error) {
                console.error("Failed to fetch user tickets:", error);
                setOrders([]);
                setTotalPages(0);
            } finally {
                setLoading(false);
            }
        };

        fetchUserTickets();
    }, [currentPage, refreshTrigger]);

    const currentTickets = orders;

    const handleCancelTicket = async () => {
        const isConfirm = await confirm(
            'Xác nhận hủy vé',
            `Nếu hủy vé này, tất cả các vé có  mã đơn hàng: ${selectedTicket.id} đều sẽ bị hủy. Bạn có chắc chắn muốn tiếp tục?`,
            'danger'
        )
        if (!isConfirm) {
            return;
        }
        try {
            await bookingApi.cancelTicket(selectedTicket.id);
            notify('Thành công', 'Hủy vé thành công', 'success');
            setSelectedTicket(null);
            setRefreshTrigger(prev => prev + 1);
        } catch (error) {
            console.error("Failed to cancel ticket:", error);
            const errorMessage = getErrorMessage(error, 'Không thể hủy vé. Vui lòng thử lại sau');
            notify('Lỗi', errorMessage, 'error');
        }
    };

    const handlePrintTicket = async () => {
        try {
            await generateTicketDocx(selectedTicket);
        } catch (error) {
            console.error("Failed to export ticket:", error);
            notify('Lỗi', 'Không thể tải xuống vé. Vui lòng thử lại sau.', 'error');
        }
    };

    const getStatusStyle = (status) => {
        switch (status) {
            case TicketStatus.BOOKED:
                return 'bg-green-500/10 text-green-500 border-green-500/20';
            case TicketStatus.PENDING:
                return 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20';
            case TicketStatus.CANCELLED:
                return 'bg-red-500/10 text-red-500 border-red-500/20';
            default:
                return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
        }
    };

    const handlePageChange = (page) => {
        if (page >= 1 && page <= totalPages) {
            setCurrentPage(page);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    return (
        <div className="min-h-screen bg-[#060b11] text-white flex flex-col font-sans">
            <HeaderClient />

            <main className="max-w-4xl mx-auto w-full px-4 pt-6 pb-10 flex-grow">
                <h1 className="text-[20px] md:text-[24px] font-bold text-center mb-3 md:mb-5">Lịch sử đặt vé</h1>

                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20 bg-[#0d141c] border border-gray-800 rounded-xl">
                        <Loader2 className="w-10 h-10 text-[#f34444] animate-spin mb-4" />
                        <p className="text-gray-400">Đang tải dữ liệu...</p>
                    </div>
                ) : currentTickets.length > 0 ? (
                    <div className="space-y-4 md:space-y-6">
                        {currentTickets.map((ticket, index) => (
                            <TicketCard
                                key={index}
                                ticket={ticket}
                                onClick={() => { setSelectedTicket(ticket); console.log(ticket); }}
                                getStatusStyle={getStatusStyle}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-14 bg-[#0d141c] border border-gray-800 rounded-xl">
                        <Ticket className="md:w-12 md:h-12 w-10 h-10 text-gray-600 mx-auto mb-4 opacity-50" />
                        <p className="md:text-[17px] text-[15px] text-gray-400">Bạn chưa có giao dịch đặt vé nào.</p>
                    </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                    <div className="flex justify-center items-center gap-2 mt-8 md:mt-10">
                        <button
                            onClick={() => handlePageChange(currentPage - 1)}
                            disabled={currentPage === 1}
                            className={`p-2 rounded-lg flex items-center justify-center transition-colors ${currentPage === 1 ? 'bg-gray-800 text-gray-500 cursor-not-allowed' : 'bg-[#0d141c] border border-gray-700 text-white hover:bg-gray-800 hover:border-gray-500 cursor-pointer'}`}
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </button>

                        <div className="flex gap-2">
                            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                                <button
                                    key={page}
                                    onClick={() => handlePageChange(page)}
                                    className={`w-10 h-10 rounded-lg font-medium transition-all duration-300 flex items-center justify-center cursor-pointer ${currentPage === page
                                        ? 'bg-[#f34444] text-white shadow-[0_0_10px_rgba(243,68,68,0.3)]'
                                        : 'bg-[#0d141c] border border-gray-700 text-gray-400 hover:bg-gray-800 hover:text-white'
                                        }`}
                                >
                                    {page}
                                </button>
                            ))}
                        </div>

                        <button
                            onClick={() => handlePageChange(currentPage + 1)}
                            disabled={currentPage === totalPages}
                            className={`p-2 rounded-lg flex items-center justify-center transition-colors ${currentPage === totalPages ? 'bg-gray-800 text-gray-500 cursor-not-allowed' : 'bg-[#0d141c] border border-gray-700 text-white hover:bg-gray-800 hover:border-gray-500 cursor-pointer'}`}
                        >
                            <ChevronRight className="w-5 h-5" />
                        </button>
                    </div>
                )}
                {/* Ticket Details Modal */}
                <TicketDetailModal
                    selectedTicket={selectedTicket}
                    onClose={() => setSelectedTicket(null)}
                    onCancel={handleCancelTicket}
                    onPrint={handlePrintTicket}
                    getStatusStyle={getStatusStyle}
                />
            </main>

            <Footer />
            {NotificationComponent}
            {ConfirmComponent}
        </div>
    );
};

export default UserTicketsPage;