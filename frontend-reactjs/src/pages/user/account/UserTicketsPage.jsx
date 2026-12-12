import { useState, useEffect } from 'react';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import { Ticket, ChevronLeft, ChevronRight, Loader2, QrCode } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { TicketStatus } from '../../../enums/ticketStatus';
import bookingApi from '../../../services/bookingApi';
import paymentApi from '../../../services/paymentApi';
import { parsePaymentHosts, safePaymentUrl } from '../../../utils/paymentUrl';
import useNotification from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';
import TicketCard from '../../../components/user/card/TicketCard';
import TicketDetailModal from '../../../components/user/card/TicketDetailModal';
import { generateTicketDocx } from '../../../utils/exportDocx';
import { getErrorMessage } from '../../../utils/errorMessage';

// OWASP A01 (open redirect): only https URLs on the payment gateway hosts are followed
const PAYMENT_HOSTS = parsePaymentHosts(import.meta.env.VITE_PAYMENT_HOSTS);

const formatVnd = (amount) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(amount ?? 0));

const UserTicketsPage = () => {
    const [currentPage, setCurrentPage] = useState(1);
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(false);
    const [totalPages, setTotalPages] = useState(0);
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const [resuming, setResuming] = useState(false);
    const { notify, NotificationComponent } = useNotification();
    const { confirm, ConfirmComponent } = useConfirm();
    const itemsPerPage = 5;
    const navigate = useNavigate();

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

                if (response.orders && Array.isArray(response.orders)) {
                    // Mỗi phần tử là 1 đơn hàng (các ghế đặt cùng lúc), không còn tách theo từng ghế
                    const formattedTickets = response.orders.map(order => {
                        const startDate = new Date(order.showtime.startTime);
                        const endDate = new Date(order.showtime.endTime);
                        const tickets = (order.tickets || []).map(t => ({
                            seatNumber: t.seat?.seatNumber,
                            seatType: t.seat?.seatType,
                            price: formatVnd(t.finalPrice)
                        }));
                        return {
                            id: order.orderCode,
                            movieName: order.showtime.movie.movieName,
                            ageRating: order.showtime.movie.ageRating,
                            roomName: order.showtime.room.name,
                            showDate: startDate.toLocaleDateString('en-GB'),
                            startTime: startDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                            endTime: endDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
                            tickets,
                            seats: tickets.map(t => t.seatNumber).join(', '),
                            price: formatVnd(order.totalPrice),
                            status: order.status,
                            paymentExpiresAt: order.paymentExpiresAt,
                            checkedInAt: order.checkedInAt,
                            createdAt: new Date(order.createAt).getTime()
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

    // Mở lại trang VNPay cho đơn chưa thanh toán (cùng mã đơn, hạn thanh toán không đổi)
    const handleResumePayment = async () => {
        setResuming(true);
        try {
            const res = await paymentApi.resumePayment(selectedTicket.id);
            const url = safePaymentUrl(res?.paymentUrl, PAYMENT_HOSTS);
            if (url) {
                window.location.href = url;
                return;
            }
            notify('Lỗi', 'Đường dẫn thanh toán không hợp lệ, vui lòng thử lại sau', 'error');
        } catch (error) {
            notify('Lỗi', getErrorMessage(error, 'Không thể tiếp tục thanh toán. Vui lòng thử lại sau'), 'error');
            setRefreshTrigger(prev => prev + 1);
        }
        setResuming(false);
    };

    const handleCancelTicket = async () => {
        const isPending = selectedTicket.status === TicketStatus.PENDING;
        const isConfirm = await confirm(
            isPending ? 'Xác nhận hủy đơn' : 'Xác nhận hủy đơn hàng',
            isPending
                ? `Hủy đơn chưa thanh toán ${selectedTicket.id}? Các ghế của đơn sẽ được trả lại và bạn có thể đặt vé mới.`
                : `Hủy đơn hàng ${selectedTicket.id} sẽ hủy toàn bộ ${selectedTicket.tickets.length} vé (ghế ${selectedTicket.seats}). Bạn có chắc chắn muốn tiếp tục?`,
            'danger'
        )
        if (!isConfirm) {
            return;
        }
        try {
            await bookingApi.cancelTicket(selectedTicket.id);
            notify('Thành công', isPending ? 'Đã hủy đơn chưa thanh toán' : 'Đã hủy đơn hàng', 'success');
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
                <h1 className="text-[20px] md:text-[24px] font-bold text-center mb-2">Lịch sử đặt vé</h1>
                <div className="flex justify-center mb-3 md:mb-5">
                    <button
                        onClick={() => navigate('/checkin')}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-gray-700 bg-[#0d141c] hover:bg-gray-800 text-sm font-medium cursor-pointer"
                    >
                        <QrCode className="w-4 h-4 text-[#f34444]" /> Check-in tại quầy
                    </button>
                </div>

                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20 bg-[#0d141c] border border-gray-800 rounded-xl">
                        <Loader2 className="w-10 h-10 text-[#f34444] animate-spin mb-4" />
                        <p className="text-gray-400">Đang tải dữ liệu...</p>
                    </div>
                ) : currentTickets.length > 0 ? (
                    <div className="space-y-4 md:space-y-6">
                        {currentTickets.map((ticket) => (
                            <TicketCard
                                key={ticket.id}
                                ticket={ticket}
                                onClick={() => setSelectedTicket(ticket)}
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
                    <div className="flex flex-wrap justify-center items-center gap-2 mt-8 md:mt-10">
                        <button
                            onClick={() => handlePageChange(currentPage - 1)}
                            disabled={currentPage === 1}
                            className={`p-2 rounded-lg flex items-center justify-center transition-colors ${currentPage === 1 ? 'bg-gray-800 text-gray-500 cursor-not-allowed' : 'bg-[#0d141c] border border-gray-700 text-white hover:bg-gray-800 hover:border-gray-500 cursor-pointer'}`}
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </button>

                        <div className="flex flex-wrap justify-center gap-2">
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
                    onResume={handleResumePayment}
                    resuming={resuming}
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