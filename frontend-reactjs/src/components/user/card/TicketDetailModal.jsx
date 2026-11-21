import React from 'react';
import { X, Printer, XCircle } from 'lucide-react';
import { TicketStatus, TicketStatusLabels } from '../../../enums/ticketStatus';
import { SeatType } from '../../../enums/ticketPriceEnums';

const TicketDetailModal = ({ selectedTicket, onClose, onCancel, onPrint, getStatusStyle }) => {
    if (!selectedTicket) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onClose}>
            <div className="bg-[#0d141c] border border-gray-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl transform transition-all" onClick={e => e.stopPropagation()}>
                {/* Modal Header */}
                <div className="flex justify-between items-center p-4 md:p-5 border-b border-gray-800 bg-[#141d26]">
                    <h2 className="text-lg md:text-xl font-bold text-white">Chi tiết vé</h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors cursor-pointer rounded-full p-1 hover:bg-gray-700">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Modal Body */}
                <div className="p-4 md:p-6 space-y-4">
                    <div className="text-center mb-4 border-b border-gray-800 pb-4">
                        <h3 className="text-lg md:text-xl font-bold text-white uppercase">{selectedTicket.movieName} - T{selectedTicket.ageRating}</h3>
                        <div className="flex items-center justify-center gap-3 mt-1 md:mt-2">
                            <p className="text-gray-400 text-sm">Mã đơn: <span className="font-mono text-white">{selectedTicket.id}</span></p>
                            <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${getStatusStyle(selectedTicket.status)} inline-block`}>
                                {TicketStatusLabels[selectedTicket.status] || selectedTicket.status}
                            </span>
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
                        <div className="flex justify-between items-center">
                            <span className="text-gray-400 text-sm">Ghế ngồi:</span>
                            <span className="font-semibold text-white">{selectedTicket.seats} - {SeatType[selectedTicket.seatType]?.label}</span>
                        </div>
                        <div className="flex justify-between items-center pt-3 mt-3 border-t border-gray-800/50">
                            <span className="text-gray-400 font-medium">Tổng tiền:</span>
                            <span className="font-bold text-[#f34444] text-lg">{selectedTicket.price}</span>
                        </div>
                    </div>
                </div>

                {/* Modal Footer */}
                <div className="p-4 md:p-5 border-t border-gray-800 bg-[#141d26] flex justify-end gap-3">
                    {selectedTicket.status !== TicketStatus.CANCELLED && (
                        <button
                            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-white font-medium transition-colors cursor-pointer border border-gray-700"
                            onClick={onCancel}
                        >
                            <XCircle className="w-4 h-4" />
                            Hủy vé
                        </button>
                    )}
                    <button
                        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#f34444] hover:bg-[#d63a3a] text-white font-medium transition-colors cursor-pointer"
                        onClick={onPrint}
                    >
                        <Printer className="w-4 h-4" />
                        In vé
                    </button>
                </div>
            </div>
        </div>
    );
};

export default TicketDetailModal;
