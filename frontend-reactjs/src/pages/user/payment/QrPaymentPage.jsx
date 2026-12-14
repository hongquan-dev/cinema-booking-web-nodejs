import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import qrcode from 'qrcode-generator';
import { Check, CheckCircle, Clock, Copy, Download, Loader2, XCircle } from 'lucide-react';
import HeaderClient from '../../../components/user/navigation/HeaderClient';
import Footer from '../../../components/user/navigation/Footer';
import useConfirm from '../../../hooks/useConfirm';
import useNotification from '../../../hooks/useNotification';
import useNow from '../../../hooks/useNow';
import bookingApi from '../../../services/bookingApi';
import paymentApi from '../../../services/paymentApi';
import { getErrorMessage } from '../../../utils/errorMessage';
import { formatCountdown, formatShowtime, remainingSeconds } from '../../../utils/pendingOrder';

const POLL_INTERVAL_MS = 3000;
const money = (value) => `${Number(value || 0).toLocaleString('vi-VN')}đ`;

// PNG (not the library's GIF) so that a saved code can be opened from the photo library by banking apps
function qrPng(text) {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const cell = 8;
    const margin = 4 * cell;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = qr.getModuleCount() * cell + 2 * margin;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(margin, margin);
    ctx.fillStyle = '#000';
    qr.renderTo2dContext(ctx, cell);
    return canvas.toDataURL('image/png');
}

function CopyRow({ label, value, display = value, highlight }) {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(String(value));
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            // clipboard refused by the browser: the text stays selectable
        }
    };
    return (
        <div className="flex items-center justify-between gap-3 py-2.5 border-b border-gray-800 last:border-0">
            <div className="min-w-0">
                <p className="text-gray-400 text-xs mb-0.5">{label}</p>
                <p className={`font-semibold text-sm md:text-base break-all ${highlight ? 'text-orange-400' : 'text-white'}`}>{display}</p>
            </div>
            <button
                onClick={copy}
                aria-label={`Sao chép ${label.toLowerCase()}`}
                className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-700 bg-gray-800 hover:bg-gray-700 text-xs cursor-pointer"
            >
                {copied ? <><Check className="w-3.5 h-3.5 text-green-400" /> Đã chép</> : <><Copy className="w-3.5 h-3.5" /> Sao chép</>}
            </button>
        </div>
    );
}

function ResultCard({ icon, title, titleClass, children, actions }) {
    return (
        <div className="w-full max-w-md mx-auto bg-[#1A1D23] rounded-2xl p-8 shadow-2xl border border-gray-800 text-center">
            <div className="flex justify-center mb-6">{icon}</div>
            <h2 className={`text-lg md:text-xl font-bold mb-2 ${titleClass}`}>{title}</h2>
            <div className="text-gray-400 mb-6 text-sm">{children}</div>
            <div className="flex flex-col gap-2">{actions}</div>
        </div>
    );
}

const primaryButton = 'w-full bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-3 rounded-lg transition-all active:scale-95 cursor-pointer';
const secondaryButton = 'w-full bg-gray-800 hover:bg-gray-700 text-white font-semibold py-2 px-3 rounded-lg transition-all active:scale-95 cursor-pointer';

/**
 * Bank transfer payment of one order (/payment/qr/:orderCode): shows the VietQR code and asks the server every few
 * seconds until the SePay webhook has confirmed the order. The page never decides by itself that an order is paid.
 */
const QrPaymentPage = () => {
    const { orderCode } = useParams();
    const navigate = useNavigate();
    const { confirm, ConfirmComponent } = useConfirm();
    const { notify, NotificationComponent } = useNotification();
    const [order, setOrder] = useState(null);
    const [error, setError] = useState('');
    const [cancelling, setCancelling] = useState(false);
    const now = useNow();

    // state is only set after the request (also called from the polling effect)
    const load = useCallback(async () => {
        try {
            const res = await paymentApi.getQrOrder(orderCode);
            setOrder(res.data);
            setError('');
        } catch (e) {
            // a network problem while waiting keeps the code on screen: the next poll tries again
            setError(e?.response?.status === 404 ? 'Không tìm thấy đơn hàng' : getErrorMessage(e, 'Không tải được đơn hàng'));
        }
    }, [orderCode]);

    const status = order?.status;
    const waiting = !status || status === 'PENDING';
    useEffect(() => {
        if (!waiting) return undefined;
        const first = setTimeout(load, 0);
        const timer = setInterval(load, POLL_INTERVAL_MS);
        return () => {
            clearTimeout(first);
            clearInterval(timer);
        };
    }, [waiting, load]);

    const qrContent = order?.transfer?.qrContent;
    const qrImage = useMemo(() => (qrContent ? qrPng(qrContent) : null), [qrContent]);
    const secondsLeft = remainingSeconds(order?.paymentExpiresAt, now);

    const handleCancel = async () => {
        const confirmed = await confirm(
            'Xác nhận hủy đơn',
            'Nếu bạn đã chuyển khoản, đừng hủy đơn: hãy đợi hệ thống xác nhận. Bạn có chắc chắn muốn hủy đơn này?',
            'danger'
        );
        if (!confirmed) return;
        setCancelling(true);
        try {
            await bookingApi.cancelTicket(orderCode);
        } catch (e) {
            notify('Lỗi', getErrorMessage(e, 'Không thể hủy đơn, vui lòng thử lại'), 'error');
        }
        await load(); // the server's answer decides: the order may have been paid meanwhile
        setCancelling(false);
    };

    const toTickets = <button onClick={() => navigate('/my-tickets')} className={primaryButton}>Xem các vé đã đặt</button>;
    const toShowtimes = <button onClick={() => navigate('/showtimes')} className={secondaryButton}>Đặt vé mới</button>;

    const renderContent = () => {
        if (!order) {
            if (!error) {
                return (
                    <div className="flex flex-col items-center py-16" role="status">
                        <Loader2 className="animate-spin text-red-500 mb-4" size={40} />
                        <p className="text-gray-400">Đang tạo mã QR...</p>
                    </div>
                );
            }
            return (
                <ResultCard icon={<XCircle className="w-12 h-12 text-red-500" />} title={error} titleClass="text-red-400" actions={toTickets}>
                    Vui lòng kiểm tra lại trong mục Lịch sử đặt vé.
                </ResultCard>
            );
        }
        if (status === 'BOOKED') {
            return (
                <ResultCard icon={<CheckCircle className="w-12 h-12 text-green-500" />} title="Thanh Toán Thành Công!" titleClass="text-green-400" actions={toTickets}>
                    Hệ thống đã nhận được tiền cho đơn <b className="text-white">{order.orderCode}</b>
                    {order.seats?.length > 0 && <> (ghế {order.seats.join(', ')})</>}. Chúc bạn xem phim vui vẻ!
                </ResultCard>
            );
        }
        if (status !== 'PENDING') {
            return (
                <ResultCard
                    icon={<XCircle className="w-12 h-12 text-red-500" />}
                    title={status === 'EXPIRED' ? 'Đơn Đã Hết Hạn' : 'Đơn Đã Được Hủy'}
                    titleClass="text-red-400"
                    actions={<>{toShowtimes}{toTickets}</>}
                >
                    Vui lòng không chuyển khoản cho đơn này nữa. Nếu bạn đã chuyển tiền, rạp sẽ hoàn lại, hãy liên hệ và cung cấp mã đơn {order.orderCode}.
                </ResultCard>
            );
        }
        if (order.paymentMethod !== 'SEPAY') {
            return (
                <ResultCard icon={<Clock className="w-12 h-12 text-yellow-500" />} title="Đơn Này Thanh Toán Qua VNPAY" titleClass="text-yellow-400" actions={toTickets}>
                    Hãy chọn &quot;Thanh toán tiếp&quot; trong mục Lịch sử đặt vé.
                </ResultCard>
            );
        }
        if (!order.transfer || secondsLeft <= 0) {
            return (
                <ResultCard
                    icon={<Clock className="w-12 h-12 text-yellow-500" />}
                    title="Đã Hết Thời Gian Thanh Toán"
                    titleClass="text-yellow-400"
                    actions={<>
                        {toTickets}
                        <button onClick={handleCancel} disabled={cancelling} className={secondaryButton}>Hủy đơn</button>
                    </>}
                >
                    Vui lòng không chuyển khoản nữa. Nếu bạn vừa chuyển tiền, hãy giữ trang này thêm ít phút, hệ thống vẫn đang chờ xác nhận từ ngân hàng.
                </ResultCard>
            );
        }

        const { transfer } = order;
        return (
            <div className="max-w-4xl mx-auto">
                <h1 className="text-lg md:text-2xl font-bold text-center mb-1">Quét mã QR để thanh toán</h1>
                <p className="text-gray-400 text-sm text-center mb-6">Mở ứng dụng ngân hàng bất kỳ và quét mã. Số tiền và nội dung đã được điền sẵn.</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-[#1A1D23] rounded-xl p-4 md:p-6 flex flex-col items-center">
                        <div className="bg-white rounded-xl p-2">
                            <img src={qrImage} alt="Mã QR chuyển khoản" className="w-60 h-60 md:w-64 md:h-64" />
                        </div>
                        <a href={qrImage} download={`QR-${order.orderCode}.png`} className="mt-3 flex items-center gap-1.5 text-sm text-gray-300 hover:text-white hover:underline">
                            <Download className="w-4 h-4" /> Tải mã QR
                        </a>
                        <div className="mt-4 flex items-center gap-2 text-sm text-yellow-400">
                            <Clock className="w-4 h-4" />
                            <span>Mã hết hạn sau <b className="font-mono">{formatCountdown(secondsLeft)}</b></span>
                        </div>
                        <div className="mt-2 flex items-center gap-2 text-sm text-gray-400" role="status">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            {error ? 'Mất kết nối, đang thử lại...' : 'Đang chờ bạn chuyển khoản...'}
                        </div>
                    </div>

                    <div className="space-y-6">
                        <div className="bg-[#1A1D23] rounded-xl p-4 md:p-6">
                            <h3 className="font-bold mb-2">Thông tin chuyển khoản</h3>
                            <p className="text-sm text-gray-300 py-1.5">{transfer.bankName}{transfer.accountName && <> · <b className="text-white">{transfer.accountName}</b></>}</p>
                            <CopyRow label="Số tài khoản" value={transfer.accountNumber} />
                            <CopyRow label="Số tiền" value={transfer.amount} display={money(transfer.amount)} />
                            <CopyRow label="Nội dung chuyển khoản" value={transfer.content} highlight />
                            <p className="mt-3 text-xs text-gray-400">
                                Nếu nhập tay, hãy giữ <b className="text-gray-200">đúng số tiền và nội dung</b> để vé được xác nhận tự động.
                            </p>
                        </div>

                        <div className="bg-[#1A1D23] rounded-xl p-4 md:p-6 text-sm space-y-1.5">
                            <p className="font-semibold uppercase">{order.movieName}</p>
                            <p className="text-gray-400">{formatShowtime(order.startTime)}{order.roomName && ` · ${order.roomName}`}</p>
                            <p className="text-gray-400">Ghế: <span className="text-white">{order.seats?.join(', ')}</span></p>
                            <button onClick={handleCancel} disabled={cancelling} className="pt-2 text-red-400 hover:text-red-300 hover:underline cursor-pointer disabled:opacity-60">
                                {cancelling ? 'Đang hủy...' : 'Hủy đơn'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-[#060b11] text-white flex flex-col client-layout font-sans">
            {ConfirmComponent}
            {NotificationComponent}
            <HeaderClient />
            <main className="flex-grow py-6 md:py-10 px-4 md:px-8">{renderContent()}</main>
            <Footer />
        </div>
    );
};

export default QrPaymentPage;
