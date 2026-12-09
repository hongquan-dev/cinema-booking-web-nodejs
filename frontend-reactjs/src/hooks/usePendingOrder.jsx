import { useCallback, useEffect, useState } from 'react';
import PendingOrderDialog from '../components/user/common/PendingOrderDialog';
import paymentApi from '../services/paymentApi';
import bookingApi from '../services/bookingApi';
import { useSession } from '../auth/session';
import { getErrorMessage } from '../utils/errorMessage';
import { parsePaymentHosts, safePaymentUrl } from '../utils/paymentUrl';

// OWASP A01 (open redirect): only https URLs on the payment gateway hosts are followed
const PAYMENT_HOSTS = parsePaymentHosts(import.meta.env.VITE_PAYMENT_HOSTS);

/**
 * The logged-in user's unpaid (PENDING) order and the dialog to resume or cancel it.
 *   pendingOrder            loaded once the session is authenticated (null when there is none)
 *   openPendingOrderDialog  re-reads the order from the server and shows the dialog; resolves to the order or null
 *   PendingOrderDialogElement  render it once in the page
 * onCancelled() runs after a successful cancel (e.g. reload the seat layout: the seats are free again).
 */
export default function usePendingOrder({ onCancelled } = {}) {
    const session = useSession();
    const authenticated = session.status === 'authenticated';
    const [loadedOrder, setPendingOrder] = useState(null);
    const pendingOrder = authenticated ? loadedOrder : null;
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const refreshPendingOrder = useCallback(async () => {
        if (!authenticated) return null;
        try {
            const res = await paymentApi.getPendingOrder();
            const order = res?.data || null;
            setPendingOrder(order);
            return order;
        } catch {
            return null;
        }
    }, [authenticated]);

    // load once the session is known to be authenticated (state is set only in the async callback)
    useEffect(() => {
        if (!authenticated) return undefined;
        let active = true;
        paymentApi.getPendingOrder()
            .then((res) => { if (active) setPendingOrder(res?.data || null); })
            .catch(() => {});
        return () => { active = false; };
    }, [authenticated]);

    const openPendingOrderDialog = useCallback(async () => {
        const order = await refreshPendingOrder();
        if (order) {
            setError(null);
            setOpen(true);
        }
        return order;
    }, [refreshPendingOrder]);

    const close = () => {
        if (!busy) setOpen(false);
    };

    const resume = async () => {
        if (!pendingOrder) return;
        setBusy(true);
        setError(null);
        try {
            const res = await paymentApi.resumePayment(pendingOrder.orderCode);
            const url = safePaymentUrl(res?.paymentUrl, PAYMENT_HOSTS);
            if (!url) {
                setError('Đường dẫn thanh toán không hợp lệ, vui lòng thử lại sau');
                setBusy(false);
                return;
            }
            window.location.href = url;
        } catch (e) {
            setError(getErrorMessage(e, 'Không thể tiếp tục thanh toán, vui lòng thử lại'));
            setBusy(false);
            refreshPendingOrder();
        }
    };

    const cancel = async () => {
        if (!pendingOrder) return;
        setBusy(true);
        setError(null);
        try {
            await bookingApi.cancelTicket(pendingOrder.orderCode);
            setPendingOrder(null);
            setOpen(false);
            onCancelled?.();
        } catch (e) {
            setError(getErrorMessage(e, 'Không thể hủy đơn, vui lòng thử lại'));
            refreshPendingOrder();
        } finally {
            setBusy(false);
        }
    };

    const PendingOrderDialogElement = open && pendingOrder ? (
        <PendingOrderDialog order={pendingOrder} busy={busy} error={error} onResume={resume} onCancel={cancel} onClose={close} />
    ) : null;

    return { pendingOrder, refreshPendingOrder, openPendingOrderDialog, PendingOrderDialogElement };
}
