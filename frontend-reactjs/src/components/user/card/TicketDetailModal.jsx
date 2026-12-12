import React from 'react';
import { X, Printer, XCircle, CreditCard } from 'lucide-react';
import { TicketStatus, TicketStatusLabels } from '../../../enums/ticketStatus';
import { SeatType } from '../../../enums/ticketPriceEnums';
import PaymentCountdown from '../common/PaymentCountdown';
import { remainingSeconds } from '../../../utils/pendingOrder';
import { formatHm } from '../../../utils/checkin';

const TicketDetailModal = ({ selectedTicket, onClose, onCancel, onPrint, onResume, resuming, getStatusStyle }) => {
    if (!selectedTicket) return null;
    const isPending = selectedTicket.status === TicketStatus.PENDING;

    return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose}>
            <div className="bg-[#0d141c] border border-gray-800 rounded-2xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl transform transition-all" onClick={e => e.stopPropagation()}>
                {/* Modal Header */}
                <div className="flex justify-between items-center p-4 md:p-5 border-b border-gray-800 bg-[#141d26] shrink-0">
                    <h2 className="text-lg md:text-xl font-bold text-white">Chi tiết đơn hàng</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors cursor-pointer rounded-full p-1 hover:bg-gray-700">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Modal Body */}
                <div className="p-4 md:p-6 space-y-4 overflow-y-auto min-h-0">
                    <div className="text-center mb-4 border-b border-gray-800 pb-4">
                        <h3 className="text-lg md:text-xl font-bold text-white uppercase">{selectedTicket.movieName} - T{selectedTicket.ageRating}</h3>
                        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 mt-1 md:mt-2">
                            <p className="text-gray-400 text-sm">Mã đơn: <span className="font-mono text-white">{selectedTicket.id}</span></p>
                            <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${getStatusStyle(selectedTicket.status)} inline-block`}>
                                {TicketStatusLabels[selectedTicket.status] || selectedTicket.status}
                            </span>
                            {selectedTicket.checkedInAt && (
                                <span className="px-3 py-1 rounded-full text-xs font-semibold border bg-blue-500/10 text-blue-400 border-blue-500/30 inline-block">
                                    Đã check-in {formatHm(selectedTicket.checkedInAt)}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="space-y-3">
                        <div className="flex justify-between items-center">
                            <span className="text-gray-400 text-sm">Thời gian:</span>
                            <span className="font-semibold text-white">{selectedTicket.startTime} - {selectedTicket.endTime}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-gray-400 text-sm">Ngày chiếu:</span>
                            <span className="font-semibold text-white">{selectedTicket.showDate}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-gray-400 text-sm">Phòng chiếu:</span>
                            <span className="font-semibold text-white">{selectedTicket.roomName}</span>
                        </div>
                        <div>
                            <p className="text-gray-400 text-sm mb-2">Vé đã đặt ({selectedTicket.tickets.length}):</p>
                            <div className="rounded-lg border border-gray-800 divide-y divide-gray-800 max-h-48 overflow-y-auto">
                                {selectedTicket.tickets.map(t => (
                                    <div key={t.seatNumber} className="flex justify-between items-center px-3 py-2 text-sm">
                                        <span className="font-semibold text-white">
                                            Ghế {t.seatNumber}
                                            <span className="ml-2 text-xs font-normal text-gray-400">{SeatType[t.seatType]?.label || t.seatType}</span>
                                        </span>
                                        <span className="text-gray-200">{t.price}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="flex justify-between items-center pt-3 mt-3 border-t border-gray-800/50">
                            <span className="text-gray-400 font-medium">Tổng tiền:</span>
                            <span className="font-bold text-[#f34444] text-lg">{selectedTicket.price}</span>
                        </div>
                        {isPending && (
                            <div className="rounded-lg bg-yellow-500/10 border border-yellow-500/20 p-3 text-sm text-gray-300 space-y-1">
                                <PaymentCountdown expiresAt={selectedTicket.paymentExpiresAt} className="font-medium" />
                                <p>Đơn chưa thanh toán đang giữ các ghế của mã đơn này. Thanh toán tiếp, hoặc hủy đơn để đặt vé khác.</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Modal Footer */}
                <div className="p-4 md:p-5 border-t border-gray-800 bg-[#141d26] flex justify-end gap-3 shrink-0">
                    {selectedTicket.status !== TicketStatus.CANCELLED && !selectedTicket.checkedInAt && (
                        <button
                            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-white font-medium transition-colors cursor-pointer border border-gray-700"
                            onClick={onCancel}
                        >
                            <XCircle className="w-4 h-4" />
                            {isPending ? 'Hủy đơn' : 'Hủy đơn hàng'}
                        </button>
                    )}
                    {isPending ? (
                        remainingSeconds(selectedTicket.paymentExpiresAt) > 0 && (
                            <button
                                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#f34444] hover:bg-[#d63a3a] text-white font-medium transition-colors cursor-pointer disabled:opacity-60"
                                onClick={onResume}
                                disabled={resuming}
                            >
                                <CreditCard className="w-4 h-4" />
                                {resuming ? 'Đang chuyển...' : 'Thanh toán tiếp'}
                            </button>
                        )
                    ) : (
                        <button
                            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#f34444] hover:bg-[#d63a3a] text-white font-medium transition-colors cursor-pointer"
                            onClick={onPrint}
                        >
                            <Printer className="w-4 h-4" />
                            In vé
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default TicketDetailModal;
