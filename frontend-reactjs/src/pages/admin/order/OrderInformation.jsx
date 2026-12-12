import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import Sidebar from '../../../components/admin/navigation/Sidebar';
import useAdminSidebar from '../../../hooks/useAdminSidebar';
import { ChevronLeft, Menu, QrCode, Printer, CheckCircle2 } from 'lucide-react';
import CustomButton from '../../../components/admin/common/CustomButton';
import Breadcrumbs from '../../../components/admin/navigation/Breadcrumbs';
import HeaderAdmin from '../../../components/admin/navigation/HeaderAdmin';
import bookingApi from '../../../services/bookingApi';
import { ShoppingCart } from 'lucide-react';
import { SeatType } from '../../../enums/ticketPriceEnums';
import useNotify from '../../../hooks/useNotification';
import useConfirm from '../../../hooks/useConfirm';
import useTicketPrinter from '../../../hooks/useTicketPrinter';
import CheckinDialog from '../../../components/admin/checkin/CheckinDialog';
import { TicketStatus } from '../../../enums/ticketStatus';
import { CHECKIN_METHOD_LABELS, formatDmy, formatHm } from '../../../utils/checkin';

export default function OrderInformation() {
    const breadcrumbPaths = ["Quản lí đơn hàng", "Chi tiết đơn hàng"];
    const { notify, NotificationComponent } = useNotify();
    const { confirm, ConfirmComponent } = useConfirm();
    const [checkinOpen, setCheckinOpen] = useState(false);

    const [isSidebarOpen, setIsSidebarOpen] = useAdminSidebar();

    // --- State Management ---
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const { id } = useParams();

    const [orderDetail, setOrderDetail] = useState(null);

    // bumped to reload the order after a check-in / print
    const [reloadKey, setReloadKey] = useState(0);
    const fetchOrderDetail = useCallback(() => setReloadKey((k) => k + 1), []);

    useEffect(() => {
        const fetchOrderDetail = async () => {
            setLoading(true);
            try {
                const response = await bookingApi.getOrderDetailsById(id);
                if (response && response.order) {
                    setOrderDetail(response.order);
                } else {
                    setOrderDetail(null);
                }
            } catch (error) {
                notify("Thất bại", "Không thể tải dữ liệu", "error");
                setOrderDetail(null);
            } finally {
                setLoading(false);
            }
        };
        if (id) {
            fetchOrderDetail();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, reloadKey]);

    const { printTickets, PrintComponent } = useTicketPrinter({ confirm, notify, onPrinted: fetchOrderDetail });
    const canCheckIn = orderDetail?.status === TicketStatus.BOOKED && !orderDetail?.checkedInAt;

    const formatDate = (dateString) => {
        if (!dateString) return null;
        const date = new Date(dateString);
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}-${month}-${year}`;
    };

    const formatTime = (dateString) => {
        if (!dateString) return null;
        const date = new Date(dateString);
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        return `${hours}:${minutes}`;
    };

    const formatCurrency = (amount) => {
        if (amount === null || amount === undefined) return "0";
        return Number(amount).toLocaleString('vi-VN');
    };

    const getSeatStyle = (type) => {
        switch (type) {
            case SeatType.VIP.value:
                return "bg-amber-50 text-amber-600 border-amber-300";
            case SeatType.SWEETBOX.value:
                return "bg-pink-50 text-pink-600 border-pink-300";
            case SeatType.STANDARD.value:
            default:
                return "bg-gray-50 text-gray-600 border-gray-300";
        }
    };

    const getStatusStyle = (status) => {
        if (status?.toLowerCase() === "chưa xác thực") {
            return "bg-red-50 text-red-600 border-red-200";
        }
        return "bg-green-50 text-green-600 border-green-200";
    };

    return (
        <div className="flex flex-col min-h-screen">
            {NotificationComponent}
            {ConfirmComponent}
            {PrintComponent}
            {checkinOpen && orderDetail && (
                <CheckinDialog
                    orderCode={orderDetail.orderCode}
                    customerLabel={orderDetail.customerName || orderDetail.userName}
                    confirm={confirm}
                    onCheckedIn={fetchOrderDetail}
                    onPrint={(code) => { setCheckinOpen(false); printTickets(code); }}
                    onClose={() => setCheckinOpen(false)}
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
                        <div className="flex-none min-h-14 py-2 flex flex-wrap items-center sticky top-0 z-10 gap-3 border-b border-gray-100 bg-white">
                            <CustomButton title="Quay lại" icon={ChevronLeft}
                                bgColor="bg-white"
                                hoverColor="hover:bg-gray-200"
                                textColor={"black"}
                                onClick={() => navigate("/admin/orders/list", {
                                    state: {
                                        restorePage: location.state?.fromPage,
                                        restoreIdSearch: location.state?.fromIdSearch,
                                        restoreMovieSearch: location.state?.fromMovieSearch
                                    }
                                })} />
                            {canCheckIn && (
                                <CustomButton title="Check-in" icon={QrCode} bgColor="bg-[#4dc3f7]" hoverColor="hover:bg-[#3db0e3]" textColor="white"
                                    onClick={() => setCheckinOpen(true)} />
                            )}
                            {orderDetail?.checkedInAt && (
                                <>
                                    <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-green-200 bg-green-50 text-green-700 text-xs sm:text-sm font-medium">
                                        <CheckCircle2 size={16} /> Khách đã check-in lúc {formatHm(orderDetail.checkedInAt)}
                                    </span>
                                    <CustomButton title={orderDetail.printCount > 0 ? `In lại vé (đã in ${orderDetail.printCount})` : "In vé"} icon={Printer}
                                        bgColor="bg-blue-500" hoverColor="hover:bg-blue-600" textColor="white"
                                        onClick={() => printTickets(orderDetail.orderCode)} />
                                </>
                            )}
                        </div>

                        {/* Main Content: Order Detail Layout */}
                        <div className="flex-1 flex flex-col overflow-y-auto pt-3 pb-5 px-2">
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

                                {/* Column 1: Order information */}
                                <div className="space-y-4">
                                    <h3 className="text-lg font-semibold text-gray-800 mb-6">Thông tin đơn hàng</h3>
                                    <div className="grid grid-cols-2 gap-y-4 text-sm">
                                        <span className="text-gray-500 font-medium">Mã đơn hàng:</span>
                                        <span className="text-gray-900 font-semibold">{orderDetail?.orderCode || "Chưa có dữ liệu"}</span>

                                        <span className="text-gray-500 font-medium">Phim:</span>
                                        <span className="text-blue-600 font-semibold">{orderDetail?.movieName || "Chưa có dữ liệu"}</span>

                                        <span className="text-gray-500 font-medium">Giờ chiếu:</span>
                                        <span>
                                            <span className="bg-orange-50 text-orange-600 px-2 py-1 rounded border border-orange-200 text-xs font-bold">
                                                {orderDetail?.startTime && orderDetail?.endTime ? `${formatTime(orderDetail.startTime)} - ${formatTime(orderDetail.endTime)}` : "Chưa có dữ liệu"}
                                            </span>
                                        </span>

                                        <span className="text-gray-500 font-medium">Ngày chiếu:</span>
                                        <span className="text-gray-900">{formatDate(orderDetail?.startTime) || "Chưa có dữ liệu"}</span>

                                        <span className="text-gray-500 font-medium">Phòng chiếu:</span>
                                        <span className="text-gray-900">{orderDetail?.roomName || "Chưa có dữ liệu"} - {orderDetail?.roomType || "Chưa có dữ liệu"}</span>

                                        <span className="text-gray-500 font-medium">Rạp chiếu:</span>
                                        <span className="text-blue-600 font-medium">{orderDetail?.theaterName || "Chưa có dữ liệu"}</span>

                                        <span className="text-gray-500 font-medium">Ngày đặt:</span>
                                        <span className="text-gray-900">{formatDate(orderDetail?.createdAt) || "Chưa có dữ liệu"}</span>

                                        <span className="text-gray-500 font-medium">Check-in:</span>
                                        <span>
                                            {orderDetail?.checkedInAt ? (
                                                <span className="flex flex-col gap-0.5">
                                                    <span className="w-fit bg-green-50 text-green-600 px-2 py-0.5 rounded border border-green-200 text-xs font-medium">
                                                        Đã check-in {formatHm(orderDetail.checkedInAt)} {formatDmy(orderDetail.checkedInAt)}
                                                    </span>
                                                    <span className="text-xs text-gray-500">
                                                        {CHECKIN_METHOD_LABELS[orderDetail.checkinMethod] || orderDetail.checkinMethod}
                                                        {orderDetail.printCount > 0 ? ` · đã in ${orderDetail.printCount} lần` : ' · chưa in vé'}
                                                    </span>
                                                </span>
                                            ) : (
                                                <span className="w-fit bg-gray-50 text-gray-500 px-2 py-0.5 rounded border border-gray-200 text-xs font-medium">Chưa check-in</span>
                                            )}
                                        </span>
                                    </div>
                                </div>

                                {/* Column 2: Customer Information */}
                                <div className="space-y-4">
                                    <h3 className="text-lg font-semibold text-gray-800 mb-6">Thông tin khách hàng</h3>
                                    <div className="grid grid-cols-2 gap-y-4 text-sm">
                                        <span className="text-gray-500 font-medium">Khách hàng:</span>
                                        <span className="text-blue-600 font-semibold">{orderDetail?.customerName || orderDetail?.userName || "Chưa có dữ liệu"}</span>

                                        <span className="text-gray-500 font-medium">Điện thoại:</span>
                                        <span className="text-gray-900">{orderDetail?.phoneNumber || "Chưa có dữ liệu"}</span>

                                        <span className="text-gray-500 font-medium">Email:</span>
                                        <span className="text-gray-900">{orderDetail?.email || "Chưa có dữ liệu"}</span>

                                        <span className="text-gray-500 font-medium">Trạng thái:</span>
                                        <span>
                                            <span className={`px-2 py-1 rounded border text-xs font-medium ${getStatusStyle(orderDetail?.verify ? "Đã xác nhận" : "Chưa xác thực")}`}>
                                                {orderDetail?.verify ? "Đã xác nhận" : "Chưa xác thực"}
                                            </span>
                                        </span>

                                        <span className="text-gray-500 font-medium">Thành tiền:</span>
                                        <span className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded border border-blue-100 font-bold w-fit">
                                            {formatCurrency(orderDetail?.totalAmount)}
                                        </span>

                                        <span className="text-gray-500 font-medium">Giảm giá:</span>
                                        <span className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded border border-blue-100 font-bold w-fit">
                                            {formatCurrency(orderDetail?.discount)}
                                        </span>

                                        <span className="text-gray-500 font-medium">Tổng tiền:</span>
                                        <span className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded border border-blue-100 font-bold w-fit">
                                            {formatCurrency(orderDetail?.finalTotalAmount)}
                                        </span>
                                    </div>
                                </div>

                                {/* Column 3: Seats & Services */}
                                <div className="space-y-8">
                                    <h3 className="text-lg font-semibold text-gray-800">Ghế & Dịch vụ</h3>

                                    {/* Table Seats */}
                                    <div className="overflow-hidden">
                                        <table className="w-full text-sm text-left">
                                            <thead className="text-gray-500 border-b border-gray-100">
                                                <tr>
                                                    <th className="pb-3 font-medium">Thông tin ghế</th>
                                                    <th className="pb-3 font-medium text-center">Loại ghế</th>
                                                    <th className="pb-3 font-medium text-right">Giá tiền</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-50">
                                                {orderDetail?.seats?.length > 0 ? orderDetail.seats.map((seat, index) => (
                                                    <tr key={index}>
                                                        <td className="py-3 font-medium text-gray-900">{seat.seatNumber || "Chưa có dữ liệu"}</td>
                                                        <td className="py-3 text-center">
                                                            <span className={`text-xs border px-2 py-0.5 rounded font-medium ${getSeatStyle(seat.seatType)}`}>
                                                                {SeatType[seat.seatType]?.label || seat.seatType || "Chưa có dữ liệu"}
                                                            </span>
                                                        </td>
                                                        <td className="py-3 text-right text-gray-900 font-medium">{formatCurrency(seat.price)}</td>
                                                    </tr>
                                                )) : (
                                                    <tr>
                                                        <td colSpan="3" className="py-3 text-center text-gray-500">Chưa có dữ liệu</td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Table Services */}
                                    <div className="overflow-hidden pt-4">
                                        <table className="w-full text-sm text-left">
                                            <thead className="text-gray-500 border-b border-gray-100">
                                                <tr>
                                                    <th className="pb-3 font-medium">Tên dịch vụ</th>
                                                    <th className="pb-3 font-medium text-center">Số lượng</th>
                                                    <th className="pb-3 font-medium text-center">Đơn giá</th>
                                                    <th className="pb-3 font-medium text-right">Tổng tiền</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-50">
                                                <tr>
                                                    <td colSpan="4" className="py-3 text-center text-gray-500">Chưa hỗ trợ tính năng này</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    );
}
