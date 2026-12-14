import { useEffect, useState } from 'react';
import bookingApi from '../services/bookingApi';
import checkinApi from '../services/checkinApi';
import PrintableTickets from '../components/admin/checkin/PrintableTickets';
import { checkinErrorMessage } from '../utils/checkin';

/**
 * Prints the tickets of a checked-in order from the browser: loads the order, records the print on the
 * server (count + time), then opens the browser's print dialog.
 * Returns { printTickets(orderCode), PrintComponent } - render PrintComponent somewhere in the page.
 */
export default function useTicketPrinter({ notify, onPrinted } = {}) {
    const [job, setJob] = useState(null); // { order, printedAt }

    useEffect(() => {
        if (!job) return undefined;
        const clear = () => setJob(null);
        window.addEventListener('afterprint', clear);
        // let the portal render before the (blocking) print dialog opens
        const timer = setTimeout(() => window.print(), 100);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('afterprint', clear);
        };
    }, [job]);

    const printTickets = async (orderCode) => {
        try {
            const res = await bookingApi.getOrderDetailsById(orderCode);
            const order = res?.order;
            if (!order) throw new Error('order not found');
            if (!order.checkedInAt) {
                notify?.('Chưa check-in', 'Khách cần check-in trước khi in vé', 'error');
                return;
            }
            const printed = await checkinApi.recordPrint(orderCode);
            setJob({ order, printedAt: printed.printedAt });
            onPrinted?.(printed);
        } catch (e) {
            notify?.('Thất bại', checkinErrorMessage(e, 'Không thể in vé, vui lòng thử lại'), 'error');
        }
    };

    const PrintComponent = job ? <PrintableTickets order={job.order} printedAt={job.printedAt} /> : null;
    return { printTickets, PrintComponent };
}
