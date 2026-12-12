import { CalendarClock, MapPin, MonitorPlay, CreditCard } from 'lucide-react';
import { TicketStatus, TicketStatusLabels } from '../../../enums/ticketStatus';
import PaymentCountdown from '../common/PaymentCountdown';
import { SeatType } from '../../../enums/ticketPriceEnums';

const TicketCard = ({ ticket, onClick, getStatusStyle }) => {
    return (
        <div
            className="bg-[#0d141c] border border-gray-800 rounded-xl p-4 md:p-6 hover:border-gray-600 transition-all duration-300 shadow-sm hover:shadow-md cursor-pointer"
            onClick={onClick}
        >
            <div className="flex flex-col md:flex-row justify-between gap-4">
                <div className="flex-1 w-full">
                    <div className="flex flex-wrap justify-between items-start gap-2 mb-3 md:mb-4">
                        <div>
                            <h3 className="text-md md:text-lg font-bold text-white uppercase tracking-wide">{ticket.movieName} - T{ticket.ageRating}</h3>
                            <p className="text-gray-400 text-sm mt-1 flex items-center gap-1">
                                Mã đơn hàng: <span className="text-white font-mono bg-gray-800 px-2 py-0.5 rounded text-xs ml-1">{ticket.id}</span>
                            </p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                            <span className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${getStatusStyle(ticket.status)} whitespace-nowrap`}>
                                {TicketStatusLabels[ticket.status] || ticket.status}
                            </span>
                            {ticket.checkedInAt && (
                                <span className="px-3 py-1 rounded-full text-xs font-semibold border bg-blue-500/10 text-blue-400 border-blue-500/30 whitespace-nowrap">
                                    Đã check-in
                                </span>
                            )}
                            {ticket.status === TicketStatus.PENDING && (
                                <PaymentCountdown expiresAt={ticket.paymentExpiresAt} className="text-xs" />
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4 bg-[#141d26] p-4 rounded-lg">
                        <div className="flex flex-col">
                            <div className="flex items-center gap-1.5 mb-1.5">
                                <CalendarClock className="w-4 h-4 text-[#f34444]" />
                                <p className="text-gray-400 text-xs font-medium">Thời gian</p>
                            </div>
                            <p className="font-bold text-base md:text-lg">{ticket.startTime} - {ticket.endTime}</p>
                            <p className="text-xs text-gray-400 mt-0.5">{ticket.showDate}</p>
                        </div>

                        <div className="flex flex-col">
                            <div className="flex items-center gap-1.5 mb-1.5">
                                <MonitorPlay className="w-4 h-4 text-[#f34444]" />
                                <p className="text-gray-400 text-xs font-medium">Phòng chiếu</p>
                            </div>
                            <p className="font-semibold text-sm md:text-base mt-auto mb-auto">{ticket.roomName}</p>
                        </div>

                        <div className="flex flex-col">
                            <div className="flex items-center gap-1.5 mb-1.5">
                                <MapPin className="w-4 h-4 text-[#f34444]" />
                                <p className="text-gray-400 text-xs font-medium">Ghế ngồi ({ticket.tickets.length} vé)</p>
                            </div>
                            <div className="flex flex-wrap gap-1.5 mt-auto mb-auto">
                                {ticket.tickets.map(t => (
                                    <span
                                        key={t.seatNumber}
                                        title={SeatType[t.seatType]?.label || t.seatType}
                                        className="font-semibold text-xs md:text-sm bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5"
                                    >
                                        {t.seatNumber}
                                    </span>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-col">
                            <div className="flex items-center gap-1.5 mb-1.5">
                                <CreditCard className="w-4 h-4 text-[#f34444]" />
                                <p className="text-gray-400 text-xs font-medium">Tổng tiền</p>
                            </div>
                            <p className="font-semibold text-[#f34444] text-base md:text-lg mt-auto mb-auto">{ticket.price}</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TicketCard;
