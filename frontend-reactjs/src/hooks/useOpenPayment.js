import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { parsePaymentHosts, paymentDestination } from '../utils/paymentUrl';

// OWASP A01 (open redirect): only https URLs on the payment gateway hosts are followed
const PAYMENT_HOSTS = parsePaymentHosts(import.meta.env.VITE_PAYMENT_HOSTS);

/**
 * openPayment(start): goes to where the customer pays, for the answer of create-url / resume: the VNPay page, or the
 * QR code page of the order. Returns false when there is no valid destination.
 */
export default function useOpenPayment() {
    const navigate = useNavigate();
    return useCallback((start) => {
        const destination = paymentDestination(start, PAYMENT_HOSTS);
        if (!destination) return false;
        if (destination.route) navigate(destination.route);
        else window.location.href = destination.url;
        return true;
    }, [navigate]);
}
