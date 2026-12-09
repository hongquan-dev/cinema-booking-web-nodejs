import { useState } from 'react';
import useNow from '../../../hooks/useNow';
import { AlertTriangle, Clock, CreditCard, X, XCircle } from 'lucide-react';
import { formatCountdown, formatShowtime, remainingSeconds } from '../../../utils/pendingOrder';

const money = (value) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value || 0);

/**
 * The user's unpaid order: resume the VNPay payment or cancel the order (which releases its seats).
 * `order` is the PendingOrder of GET /api/payment/pending.
 */
export default function PendingOrderDialog({ order, busy, error, onResume, onCancel, onClose }) {
    const now = useNow();
    const [confirmingCancel, setConfirmingCancel] = useState(false);
    const secondsLeft = remainingSeconds(order?.paymentExpiresAt, now);

    if (!order) return null;
    const payable = order.payable && secondsLeft > 0;

    return (
        <div className="fixed inset-0 z-9999 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4" onClick={busy ? undefined : onClose}>
            <div className="bg-white w-full max-w-md rounded-xl shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-start justify-between px-5 py-4">
                    <div className="flex items-center gap-2.5">
                        <div className="p-1.5 rounded-lg bg-amber-50">
                            <AlertTriangle className="w-5 h-5 text-amber-500" />
                        </div>
                        <h3 className="text-base font-bold text-gray-800 leading-tight">Bạn có đơn hàng chưa thanh toán</h3>
                    </div>
                    <button onClick={onClose} disabled={busy} className="text-gray-400 hover:text-gray-600 p-1 hover:bg-gray-100 rounded-full cursor-pointer">
                        <X size={18} />
                    </button>
                </div>

                <div className="px-5 pb-4 space-y-3 text-sm">
                    <p className="text-gray-500 leading-snug">
                        Mỗi tài khoản chỉ giữ được một đơn chờ thanh toán. Hãy thanh toán tiếp đơn này, hoặc hủy đơn để chọn ghế mới.
                    </p>

                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-1.5 text-gray-700">
                        <div className="flex justify-between gap-3"><span className="text-gray-500">Phim</span><span className="font-semibold text-right">{order.movieName}</span></div>
                        <div className="flex justify-between gap-3"><span className="text-gray-500">Suất chiếu</span><span className="font-semibold text-right">{formatShowtime(order.startTime)}{order.roomName ? ` · ${order.roomName}` : ''}</span></div>
                        <div className="flex justify-between gap-3"><span className="text-gray-500">Ghế</span><span className="font-semibold text-right">{order.seats?.join(', ')}</span></div>
                        <div className="flex justify-between gap-3"><span className="text-gray-500">Mã đơn</span><span className="font-mono text-xs bg-white border border-gray-200 px-1.5 py-0.5 rounded">{order.orderCode}</span></div>
                        <div className="flex justify-between gap-3 pt-1.5 border-t border-gray-200"><span className="text-gray-500">Tổng tiền</span><span className="font-bold text-red-600">{money(order.totalAmount)}</span></div>
                    </div>

                    <div className={`flex items-center gap-2 rounded-lg px-3 py-2 ${payable ? 'bg-blue-50 text-blue-700' : 'bg-red-50 text-red-600'}`}>
                        <Clock className="w-4 h-4 shrink-0" />
                        {payable
                            ? <span>Thời gian thanh toán còn lại: <b className="font-mono">{formatCountdown(secondsLeft)}</b></span>
                            : <span>Đơn đã hết thời gian thanh toán. Vui lòng hủy đơn để đặt vé mới.</span>}
                    </div>

                    {error && <p className="text-red-600">{error}</p>}
                </div>

                <div className="px-5 py-4 bg-gray-50/50 flex justify-end gap-3 border-t border-gray-100">
                    {confirmingCancel ? (
                        <>
                            <span className="mr-auto self-center text-sm text-gray-600">Hủy đơn này?</span>
                            <button onClick={() => setConfirmingCancel(false)} disabled={busy}
                                className="px-4 py-2 bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 text-sm font-semibold rounded-lg cursor-pointer">
                                Không
                            </button>
                            <button onClick={onCancel} disabled={busy}
                                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60">
                                {busy ? 'Đang hủy...' : 'Xác nhận hủy'}
                            </button>
                        </>
                    ) : (
                        <>
                            <button onClick={() => setConfirmingCancel(true)} disabled={busy}
                                className="flex items-center gap-1.5 px-4 py-2 bg-white border border-red-200 hover:bg-red-50 text-red-600 text-sm font-semibold rounded-lg cursor-pointer">
                                <XCircle className="w-4 h-4" /> Hủy đơn
                            </button>
                            {payable && (
                                <button onClick={onResume} disabled={busy}
                                    className="flex items-center gap-1.5 px-5 py-2 bg-[#f34444] hover:bg-[#d63a3a] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60">
                                    <CreditCard className="w-4 h-4" /> {busy ? 'Đang chuyển...' : 'Thanh toán tiếp'}
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
