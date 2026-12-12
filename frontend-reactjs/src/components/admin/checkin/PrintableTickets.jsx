import { createPortal } from 'react-dom';
import { SeatType } from '../../../enums/ticketPriceEnums';
import { formatDmy, formatHm } from '../../../utils/checkin';

const formatVnd = (amount) => `${Number(amount ?? 0).toLocaleString('vi-VN')}đ`;

/**
 * Tickets of one order laid out for printing (one ticket per seat). Rendered as a direct child of <body> with the
 * class "print-area": on screen it is hidden, when printing only it is shown (see index.css).
 */
export default function PrintableTickets({ order, printCount, printedAt }) {
    if (!order) return null;
    const isReprint = printCount > 1;
    return createPortal(
        <div className="print-area">
            <div className="print-tickets">
                {order.seats.map((seat) => (
                    <section key={seat.seatNumber} className="print-ticket">
                        <header className="print-ticket__header">
                            <span className="print-ticket__cinema">{order.theaterName}</span>
                            {isReprint && <span className="print-ticket__reprint">BẢN IN LẠI ({printCount})</span>}
                        </header>
                        <h1 className="print-ticket__movie">{order.movieName}</h1>
                        <dl className="print-ticket__grid">
                            <dt>Ngày</dt><dd>{formatDmy(order.startTime)}</dd>
                            <dt>Suất chiếu</dt><dd>{formatHm(order.startTime)} - {formatHm(order.endTime)}</dd>
                            <dt>Phòng</dt><dd>{order.roomName}{order.roomType ? ` (${order.roomType})` : ''}</dd>
                            <dt>Loại ghế</dt><dd>{SeatType[seat.seatType]?.label || seat.seatType}</dd>
                        </dl>
                        <div className="print-ticket__seat">
                            <span>GHẾ</span>
                            <strong>{seat.seatNumber}</strong>
                        </div>
                        <footer className="print-ticket__footer">
                            <div>Giá vé: <b>{formatVnd(seat.price)}</b></div>
                            <div>Mã đơn: {order.orderCode}</div>
                            <div>Khách hàng: {order.customerName || order.userName}</div>
                            <div>In lúc: {formatHm(printedAt)} {formatDmy(printedAt)}</div>
                        </footer>
                    </section>
                ))}
            </div>
        </div>,
        document.body,
    );
}
