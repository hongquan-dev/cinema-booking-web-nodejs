import useNow from '../../../hooks/useNow';
import { Clock } from 'lucide-react';
import { formatCountdown, remainingSeconds } from '../../../utils/pendingOrder';

/** Live "time left to pay" of an unpaid order; `expiresAt` = paymentExpiresAt from the server. */
export default function PaymentCountdown({ expiresAt, className = '' }) {
    const seconds = remainingSeconds(expiresAt, useNow());

    return (
        <span className={`inline-flex items-center gap-1 ${seconds > 0 ? 'text-yellow-500' : 'text-red-500'} ${className}`}>
            <Clock className="w-3.5 h-3.5" />
            {seconds > 0 ? <>Còn <b className="font-mono">{formatCountdown(seconds)}</b> để thanh toán</> : 'Đã hết thời gian thanh toán'}
        </span>
    );
}
