/**
 * OWASP A02-3: a production build must not talk to a remote API over plain http (tokens and the refresh cookie
 * would travel in clear). Used by vite.config.js; pure so it can be tested with `node --test`.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * @param {object} opts
 * @param {string} opts.apiUrl         VITE_API_URL (after fallback)
 * @param {string} opts.mode           vite mode ("production", "development", ...)
 * @param {string|boolean} [opts.allowInsecure] VITE_ALLOW_INSECURE_API ("true" skips the check)
 * @returns {string|null} error message, or null when the build may proceed
 */
export function checkApiUrlSecurity({ apiUrl, mode, allowInsecure } = {}) {
  if (mode !== "production") return null;
  if (allowInsecure === true || String(allowInsecure ?? "").trim().toLowerCase() === "true") return null;
  const value = String(apiUrl ?? "").trim();
  if (!/^http:\/\//i.test(value)) return null;
  let hostname;
  try {
    hostname = new URL(value).hostname.toLowerCase();
  } catch {
    return `VITE_API_URL không hợp lệ: "${value}".`;
  }
  if (LOCAL_HOSTS.has(hostname) || hostname.endsWith(".localhost")) return null;
  return (
    `VITE_API_URL="${value}" dùng http:// tới máy chủ "${hostname}" trong bản build production (OWASP A02-3). ` +
    "Hãy dùng https://, hoặc đặt VITE_ALLOW_INSECURE_API=true nếu thật sự cần bỏ qua kiểm tra này."
  );
}
