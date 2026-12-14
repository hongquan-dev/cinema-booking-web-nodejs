/**
 * OWASP A01/A10 (open redirect): the payment URL returned by POST /api/payment/create-url is only followed when it
 * is an absolute https:// URL, without credentials, whose host is exactly one of the payment gateway hosts
 * (VITE_PAYMENT_HOSTS, comma-separated; default: the VNPay sandbox hosts - vnpaytest.vn is the one issued to new
 * merchants - and the production host). No subdomain matching.
 */
export const DEFAULT_PAYMENT_HOSTS = "sandbox.vnpayment.vn,sandbox.vnpaytest.vn,pay.vnpay.vn";

// " Sandbox.VNPayment.vn , pay.vnpay.vn," -> ["sandbox.vnpayment.vn", "pay.vnpay.vn"]; empty/unset -> defaults
export function parsePaymentHosts(value) {
  const hosts = (typeof value === "string" ? value : "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  return hosts.length > 0 ? hosts : parsePaymentHosts(DEFAULT_PAYMENT_HOSTS);
}

/**
 * @param {unknown} value paymentUrl from the server
 * @param {string[]} allowedHosts result of parsePaymentHosts
 * @returns {string|null} the normalized URL to navigate to, or null when it must not be followed
 */
export function safePaymentUrl(value, allowedHosts = parsePaymentHosts(DEFAULT_PAYMENT_HOSTS)) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > 4096) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  if (!allowedHosts.includes(url.hostname.toLowerCase())) return null;
  return url.href;
}

/**
 * Where to pay an order, from the answer of create-url / resume { orderCode, paymentMethod, paymentUrl }:
 * { route } = page of this site (QR code), { url } = payment gateway, null = nothing that may be followed.
 */
export function paymentDestination(start, allowedHosts) {
  if (start?.paymentMethod === "SEPAY") {
    return typeof start.orderCode === "string" && /^[0-9A-Za-z]+$/.test(start.orderCode)
      ? { route: `/payment/qr/${start.orderCode}` }
      : null;
  }
  const url = safePaymentUrl(start?.paymentUrl, allowedHosts);
  return url ? { url } : null;
}
