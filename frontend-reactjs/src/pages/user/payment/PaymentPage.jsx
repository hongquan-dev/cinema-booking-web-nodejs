import { useState } from 'react';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import { useLocation, useNavigate } from 'react-router-dom';
import vietqrLogo from '../../../assets/payment_method_logo/vietqr_logo.png';
import vnpayLogo from '../../../assets/payment_method_logo/vnpay_logo.webp';
import viettelMoneyLogo from '../../../assets/payment_method_logo/viettelmoney_logo.png';
import momoLogo from '../../../assets/payment_method_logo/momo_logo.jpg';
import useConfirm from '../../../hooks/useConfirm';
import useNotification from '../../../hooks/useNotification';
import paymentApi from '../../../services/paymentApi';
import userApi from '../../../services/userApi';
import { getSession } from '../../../auth/sessionStore';
import { ROLE_ADMIN } from '../../../auth/authLogic';
import { getErrorCode, getErrorMessage } from '../../../utils/errorMessage';
import { parsePaymentHosts, safePaymentUrl } from '../../../utils/paymentUrl';

// OWASP A01 (open redirect): only https URLs on the payment gateway hosts are followed
const PAYMENT_HOSTS = parsePaymentHosts(import.meta.env.VITE_PAYMENT_HOSTS);

const PaymentPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { confirm, ConfirmComponent } = useConfirm();
    const { notify, NotificationComponent } = useNotification();

    const { showtime, selectedSeats, totalPrice } = location.state || {};
    // OWASP A10-15: hooks before the early return below (Rules of Hooks)
    const [selectedMethod, setSelectedMethod] = useState('vnpay');
    const [isAgreed, setIsAgreed] = useState(false);

    if (!showtime || !selectedSeats || selectedSeats.length === 0 || !totalPrice) {
        return (
            <div className="min-h-screen bg-[#060b11] text-[#e5e7eb] flex flex-col client-layout font-sans">
                <HeaderClient />
                <main className="flex-grow py-10 md:py-10 px-4 md:px-8">
                    <div className="bg-[#060b11] text-white flex items-center justify-center h-full pt-10">
                        <div className="text-center">
                            <p className="mb-4">Không tìm thấy thông tin thanh toán.</p>
                            <button onClick={() => navigate('/showtimes')} className="bg-red-600 px-4 py-2 rounded font-medium cursor-pointer hover:bg-red-700 transition-colors">
                                Quay lại đặt vé
                            </button>
                        </div>
                    </div>
                </main>
                <Footer />
            </div>
        );
    }

    const movie = showtime.movie;

    const formatStartTime = (isoString) => {
        if (!isoString) return "";
        const date = new Date(isoString);
        const hours = date.getHours().toString().padStart(2, '0');
        const minutes = date.getMinutes().toString().padStart(2, '0');
        return `${hours}:${minutes}`;
    };

    const handleConfirmPayment = async () => {
        try {
            // OWASP A01-10: logged-in state and role come from the server-confirmed in-memory session
            const session = getSession();
            if (session.status !== 'authenticated') {
                const isConfirmed = await confirm(
                    "Chưa đăng nhập",
                    "Vui lòng đăng nhập để thực hiện chức năng này",
                    "info"
                );
                if (!isConfirmed) {
                    return;
                }
                navigate('/login', {
                    state: {
                        from: location.pathname,
                        bookingData: { showtime, selectedSeats, totalPrice }
                    }
                });
                return;
            }
            const seatIds = selectedSeats.map(seat => seat.id);
            if (session.user?.role === ROLE_ADMIN) {
                await notify('Không thành công', 'Bạn không có quyền thực hiện chức năng này', 'error');
                return;
            }

            if (selectedMethod === 'vnpay') {
                const isConfirmed = await confirm(
                    "Xác nhận thanh toán",
                    `Bạn có chắc chắn muốn tiến hành thanh toán ${totalPrice.toLocaleString('vi-VN')} VNĐ qua cổng VNPAY Sandbox cho ghế ${selectedSeats.map(seat => seat.seatNumber).join(', ')} ?`, 'info'
                );

                if (!isConfirmed) {
                    return;
                }

                // Người mua lấy từ token, giá do server tự tính (OWASP A06-1) - chỉ gửi suất chiếu và ghế.
                const payload = {
                    showtimeId: showtime.id,
                    seatIds: seatIds
                };

                try {
                    const res = await paymentApi.createPaymentUrl(payload);

                    const paymentUrl = res && res.paymentUrl ? safePaymentUrl(res.paymentUrl, PAYMENT_HOSTS) : null;
                    if (paymentUrl) {
                        window.location.href = paymentUrl;
                    } else if (res && res.paymentUrl) {
                        await notify('Lỗi xảy ra', 'Đường dẫn thanh toán không hợp lệ, vui lòng thử lại sau', 'error');
                    } else {
                        await notify('Lỗi xảy ra', 'Không thể khởi tạo đường dẫn thanh toán từ hệ thống', 'error');
                    }
                } catch (error) {
                    const code = getErrorCode(error);
                    // OWASP A07-6 / A06-10: server từ chối (403) tài khoản chưa xác thực email hoặc tài khoản quản trị
                    if (error?.response?.status === 403 && code === 'EMAIL_NOT_VERIFIED') {
                        const resend = await confirm(
                            'Chưa xác thực email',
                            'Bạn cần xác thực email trước khi đặt vé. Gửi lại email xác thực ngay bây giờ?',
                            'info'
                        );
                        if (resend) {
                            try {
                                await userApi.requestMyVerification();
                                await notify('Đã gửi email', 'Vui lòng kiểm tra hộp thư và bấm vào liên kết xác thực, sau đó đặt vé lại.', 'success');
                            } catch {
                                await notify('Thất bại', 'Không thể gửi email xác thực. Vui lòng thử lại sau.', 'error');
                            }
                        }
                        return;
                    }
                    if (error?.response?.status === 403 && code === 'ADMIN_CANNOT_BOOK') {
                        await notify('Không thành công', getErrorMessage(error), 'error');
                        return;
                    }
                    // OWASP A10-14: never show raw server data (only short 4xx business messages)
                    await notify('Lỗi hệ thống', getErrorMessage(error, 'Có lỗi xảy ra trong quá trình thanh toán'), 'error');
                }
            }

            else {
                // Vé chỉ được tạo qua cổng thanh toán (OWASP A06-2) - các phương thức khác chưa hỗ trợ.
                await notify('Chưa hỗ trợ', 'Phương thức thanh toán này hiện chưa được hỗ trợ, vui lòng chọn VNPAY', 'info');
            }
        } catch {
            await notify('Lỗi kết nối', 'Có lỗi xảy ra trong quá trình kết nối cổng thanh toán', 'error');
        }
    };

    return (
        <div className="min-h-screen bg-[#060b11] text-[#e5e7eb] flex flex-col client-layout font-sans">
            {ConfirmComponent}
            {NotificationComponent}

            <HeaderClient />

            <main className="flex-grow py-10 md:py-10 px-4 md:px-8">
                <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">

                    {/* LEFT COLUMN: MOVIE AND BILLING INFORMATION */}
                    <div className="lg:col-span-2 space-y-6">

                        {/* 1. Movie Information Card */}
                        <div className="bg-[#1A1D23] rounded-xl p-6 md:p-6 shadow-sm">
                            <h3 className="text-[16px] font-bold mb-6 text-white">Thông tin phim</h3>

                            {/* Change grid-cols-1 to grid-cols-2 to maintain 2 columns on small screens */}
                            <div className="grid grid-cols-2 gap-y-6 gap-x-4">

                                {/* Full width for Movie Name to match the 'Phim' row in your screenshot */}
                                <div className="col-span-2">
                                    <p className="text-gray-400 text-sm md:text-base mb-0.5">Phim</p>
                                    <p className="font-semibold uppercase text-sm md:text-base">{movie.movieName} - T{movie.ageRating}</p>
                                </div>

                                {/* Showtime - Left Column */}
                                <div>
                                    <p className="text-gray-400 text-sm md:text-base mb-0.5">Ngày giờ chiếu</p>
                                    <p className="font-semibold text-sm md:text-base">
                                        <span className="text-orange-500">{formatStartTime(showtime.startTime)}</span> - {new Date(showtime.startTime).toLocaleDateString('vi-VN')}
                                    </p>
                                </div>

                                {/* Seats - Right Column */}
                                <div className="pl-4 sm:pl-4">
                                    <p className="text-gray-400 text-sm md:text-base mb-0.5">Ghế</p>
                                    <p className="font-semibold text-sm md:text-base">{selectedSeats.map(s => s.seatNumber).join(', ')}</p>
                                </div>

                                {/* Format - Left Column */}
                                <div>
                                    <p className="text-gray-400 text-sm md:text-base mb-0.5">Định dạng</p>
                                    <p className="font-semibold text-sm md:text-base">{showtime.room.roomType}</p>
                                </div>

                                {/* Hall - Right Column */}
                                <div className="pl-4 sm:pl-4">
                                    <p className="text-gray-400 text-sm md:text-base mb-0.5">Phòng chiếu</p>
                                    <p className="font-semibold text-sm md:text-base">{showtime.room.name}</p>
                                </div>

                            </div>
                        </div>

                        {/* 2. Billing Details Table */}
                        <div className="bg-[#1A1D23] rounded-xl p-6 md:p-6 shadow-sm">
                            <h3 className="text-md font-bold mb-6 text-white">Thông tin thanh toán</h3>

                            <div className="w-full rounded-xl border border-gray-800 overflow-hidden">

                                {/* Header Row - Table-like header using flex */}
                                <div className="flex bg-[#1f2937]/50 p-4 border-b border-gray-800 text-sm font-bold text-white">
                                    <div className="flex-1 text-left">Danh mục</div>
                                    <div className="flex-1 text-center">Số lượng</div>
                                    <div className="flex-1 text-right">Tổng tiền</div>
                                </div>

                                {/* Data Row - Table-like row for seat information */}
                                <div className="flex p-4 text-sm md:text-base items-center">
                                    {/* flex-1 makes this column wider for the seat name */}
                                    <div className="flex-1 text-left text-gray-300">
                                        {selectedSeats.map(s => s.seatNumber).join(', ')}
                                    </div>

                                    {/* flex-1 for equal width distribution */}
                                    <div className="flex-1 text-center text-gray-300">
                                        {selectedSeats.length}
                                    </div>

                                    {/* text-right to align price to the edge */}
                                    <div className="flex-1 text-right font-medium text-gray-200">
                                        {totalPrice.toLocaleString('vi-VN')}đ
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* RIGHT COLUMN: PAYMENT METHODS & SUMMARY */}
                    <div className="lg:col-span-1 space-y-6">

                        {/* 3. Payment Method Selection */}
                        <div className="bg-[#1A1D23] rounded-xl p-6 md:p-6 shadow-sm">
                            <h3 className="text-base md:text-lg font-bold mb-6">Phương thức thanh toán</h3>
                            <div className="space-y-3">
                                {[
                                    { id: 'vnpay', name: 'VNPAY', logo: vnpayLogo, style: 'w-12 h-4 mr-2' },
                                    { id: 'vietqr', name: 'VietQR', logo: vietqrLogo, style: 'w-12 h-3 mr-2' },
                                    { id: 'viettel', name: 'Viettel Money', logo: viettelMoneyLogo, style: 'w-12 h-4 mr-2' },
                                    { id: 'momo', name: 'MoMo', logo: momoLogo, style: 'w-12 h-5 mr-2 rounded-sm' },
                                ].map((method) => (
                                    <label
                                        key={method.id}
                                        className={`flex items-center p-3 md:p-4 rounded-xl border transition-all cursor-pointer ${selectedMethod === method.id
                                            ? 'border-red-600 bg-red-600/5 shadow-[0_0_10px_rgba(229,25,50,0.1)]'
                                            : 'border-gray-800 hover:border-gray-700'
                                            }`}
                                    >
                                        <input
                                            type="radio"
                                            name="payment"
                                            className="hidden"
                                            checked={selectedMethod === method.id}
                                            onChange={() => setSelectedMethod(method.id)}
                                        />
                                        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mr-4 shrink-0 ${selectedMethod === method.id ? 'border-red-600' : 'border-gray-600'
                                            }`}>
                                            {selectedMethod === method.id && <div className="w-2.5 h-2.5 bg-red-600 rounded-full shadow-[0_0_5px_#e51932]"></div>}
                                        </div>
                                        <img src={method.logo} alt={method.name} className={method.style} />
                                        <span className="text-sm font-medium">{method.name}</span>
                                    </label>
                                ))}
                            </div>

                            {/* Cost Breakdown */}
                            <div className="mt-3 pt-3 border-t border-gray-800 space-y-3">
                                <h4 className="font-bold mb-4 text-sm md:text-base">Chi phí</h4>
                                <div className="flex justify-between text-sm md:text-base">
                                    <span>Thanh toán</span>
                                    <span className="font-bold">{totalPrice.toLocaleString('vi-VN')}đ</span>
                                </div>
                                <div className="flex justify-between text-sm md:text-base">
                                    <span>Phí</span>
                                    <span className="font-bold">0đ</span>
                                </div>
                                <div className="flex justify-between text-base md:text-lg pt-2 border-t border-gray-800">
                                    <span className="font-semibold">Tổng cộng</span>
                                    <span className="font-semibold text-white">{totalPrice.toLocaleString('vi-VN')}đ</span>
                                </div>
                            </div>

                            {/* Policy Agreement Checkbox */}
                            <div className="mt-6 flex items-start gap-3">
                                <input
                                    type="checkbox"
                                    className="mt-1 md:mt-2 w-7 h-7 accent-red-600 rounded cursor-pointer"
                                    id="terms"
                                    checked={isAgreed}
                                    onChange={(e) => setIsAgreed(e.target.checked)}
                                />
                                <label htmlFor="terms" className="text-[12px] md:text-sm font-medium leading-relaxed cursor-pointer select-none">
                                    Tôi xác nhận các thông tin đã chính xác và đồng ý với các <span className="text-blue-500 underline">điều khoản & chính sách</span>
                                </label>
                            </div>

                            {/* Action Buttons */}
                            <div className="mt-6 space-y-3">
                                <button
                                    disabled={!isAgreed}
                                    onClick={handleConfirmPayment}
                                    className={`w-full py-3 rounded-3xl font-semibold tracking-widest text-sm transition-all duration-300
                                        ${isAgreed
                                            ? 'bg-[#e51932] text-white hover:bg-red-700 shadow-lg shadow-red-900/20 active:scale-95 cursor-pointer'
                                            : 'bg-[#e51932]/70 text-gray-400 opacity-50 cursor-not-allowed'}
                                    `}
                                >
                                    Thanh toán
                                </button>
                                <button className="w-full cursor-pointer py-2 font-medium text-sm hover:text-white hover:underline transition-all"
                                    onClick={() => navigate(`/booking/${showtime.id}`)}>
                                    Quay lại
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            <Footer />
        </div>
    );
};

export default PaymentPage;
