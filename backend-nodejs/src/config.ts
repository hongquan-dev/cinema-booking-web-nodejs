/**
 * Port of application.properties. Values come from .env (loaded by @nestjs/config).
 * Read lazily so .env is loaded before first access.
 */
const env = (key: string, fallback?: string): string => {
  const v = process.env[key];
  if (v === undefined || v === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing environment variable ${key} (see .env.example)`);
  }
  return v;
};

export const appConfig = {
  get port() { return Number(env('PORT', '8082')); },
  /** app.backend.url */
  get backendUrl() { return env('APP_BACKEND_URL', 'http://localhost:8082'); },
  /** app.pythonAI.url */
  get pythonAiUrl() { return env('APP_PYTHON_AI_URL', 'http://localhost:8000'); },
  /** jwt.secret */
  get jwtSecret() { return env('JWT_SECRET'); },
  /** OWASP A04-8: `iss` claim written into and required from every token */
  get jwtIssuer() { return env('JWT_ISSUER', 'cinema-booking-api'); },
  /** OWASP A04-8: `aud` claim written into and required from every token */
  get jwtAudience() { return env('JWT_AUDIENCE', 'cinema-booking-web'); },
  /** OWASP A04-6: raw BCRYPT_COST (clamped to 10..14, default 12, by bcryptCost() in java-compat.ts) */
  get bcryptCost() { return env('BCRYPT_COST', ''); },
  /** OWASP A10-B2: raw HTTP_REQUEST_TIMEOUT_MS (parsed by buildHttpServerTimeouts, default 30000) */
  get httpRequestTimeoutMs() { return env('HTTP_REQUEST_TIMEOUT_MS', ''); },
  /** OWASP A07-9: base64 32-byte key encrypting TOTP secrets (unset = MFA endpoints answer 503) */
  get mfaEncryptionKey() { return env('MFA_ENCRYPTION_KEY', ''); },
  /** OWASP A07-9: when true, an admin without MFA gets 403 MFA_SETUP_REQUIRED on /api/admin/** (default false) */
  get adminMfaRequired() { return env('ADMIN_MFA_REQUIRED', 'false').trim().toLowerCase() === 'true'; },
  /** Counter check-in opens this many minutes before the showtime; null (unset) = any time before it */
  get checkinOpensMinutes(): number | null {
    const v = env('CHECKIN_OPENS_MINUTES', '').trim();
    return /^\d+$/.test(v) ? Number(v) : null;
  },
  /** spring.servlet.multipart.max-file-size */
  get maxFileSizeBytes() { return Number(env('MAX_FILE_SIZE_MB', '5')) * 1024 * 1024; },
  /** OWASP A02-4: comma-separated exact frontend origins (unset = http://localhost:5173, see http-security.ts) */
  get corsOrigins() { return env('CORS_ORIGINS', ''); },
  /** OWASP A04-1: Secure flag of the refresh-token cookie (unset = true only when NODE_ENV=production) */
  get refreshCookieSecure() {
    const v = env('REFRESH_COOKIE_SECURE', '');
    return v === '' ? process.env.NODE_ENV === 'production' : v === 'true';
  },
  /** OWASP A04-1: SameSite of the refresh-token cookie, strict (default) or lax (see auth/refresh-token.ts) */
  get refreshCookieSameSite() { return env('REFRESH_COOKIE_SAMESITE', ''); },
  /** OWASP A02-5: max JSON / urlencoded body size (unset = 100kb) */
  get bodyLimit() { return env('BODY_LIMIT', ''); },
  /** Express "trust proxy" (OWASP A07-1 rate limit by client IP): unset = ignore X-Forwarded-For */
  get trustProxy() { return env('TRUST_PROXY', ''); },
  /** OWASP A09-5: application log format, json (default) or text */
  get logFormat() { return env('LOG_FORMAT', 'json'); },
  /** OWASP A10-4: timeout (ms) of every call to an external service (AI chatbot, MinIO storage) */
  get externalTimeoutMs() { return Number(env('EXTERNAL_TIMEOUT_MS', '10000')) || 10000; },
  /** OWASP A09-7: Slack-compatible incoming webhook for SECURITY_ALERT lines (unset = disabled; https in production) */
  get alertWebhookUrl() { return env('ALERT_WEBHOOK_URL', '').trim(); },
  /** OWASP A09-7: at most one webhook POST per alert rule per this many ms (default 300000 = 5 minutes) */
  get alertWebhookMinIntervalMs() {
    const n = Number(env('ALERT_WEBHOOK_MIN_INTERVAL_MS', '300000'));
    return Number.isFinite(n) && n >= 0 ? n : 300_000;
  },
  /** OWASP A09-7: timeout (ms) of one webhook POST (default 3000) */
  get alertWebhookTimeoutMs() { return Number(env('ALERT_WEBHOOK_TIMEOUT_MS', '3000')) || 3000; },

  db: {
    get host() { return env('DB_HOST', 'localhost'); },
    get port() { return Number(env('DB_PORT', '5432')); },
    get name() { return env('DB_NAME', 'cinema_booking_db'); },
    get username() { return env('DB_USERNAME', 'postgres'); },
    get password() { return env('DB_PASSWORD'); },
    get logging() { return env('DB_LOGGING', 'false') === 'true'; },
  },

  /** Image storage: MinIO / S3-compatible (replaces Cloudinary, see common/storage.service.ts) */
  storage: {
    /** S3 API endpoint the backend talks to, e.g. http://localhost:9010 */
    get endpoint() { return env('MINIO_ENDPOINT', 'http://localhost:9010'); },
    get region() { return env('MINIO_REGION', 'us-east-1'); },
    get accessKey() { return env('MINIO_ACCESS_KEY'); },
    get secretKey() { return env('MINIO_SECRET_KEY'); },
    get bucket() { return env('MINIO_BUCKET', 'cinema-images'); },
    /** Pictures of the customer care chat: no anonymous access, only read through the backend */
    get privateBucket() { return env('MINIO_PRIVATE_BUCKET', 'cinema-private'); },
    /** Base URL browsers load images from (saved in the DB): `${MINIO_PUBLIC_URL}/<folder>/<file>` */
    get publicUrl() { return env('MINIO_PUBLIC_URL', 'http://localhost:9010/cinema-images'); },
  },

  vnpay: {
    /** vnpay.vnp_Url */
    get url() { return env('VNPAY_URL'); },
    /** vnpay.vnp_TmnCode */
    get tmnCode() { return env('VNPAY_TMN_CODE'); },
    /** vnpay.vnp_HashSecret */
    get hashSecret() { return env('VNPAY_HASH_SECRET'); },
    /** vnpay.vnp_ReturnUrl */
    get returnUrl() { return env('VNPAY_RETURN_URL'); },
  },

  /** Payment by bank transfer (VietQR), confirmed by the SePay webhook (modules/account/payment/sepay.service.ts) */
  sepay: {
    /** Both are needed: without the webhook secret a customer could pay an order that nothing would ever confirm */
    get configured() { return this.accountNumber !== '' && this.webhookSecret !== ''; },
    /** Account that receives the money: the one linked to SePay, or its virtual account (VA) */
    get accountNumber() { return env('SEPAY_ACCOUNT_NUMBER', '').replace(/\s+/g, ''); },
    /** Secret key of the webhook (authentication HMAC-SHA256 in SePay) */
    get webhookSecret() { return env('SEPAY_WEBHOOK_SECRET', '').trim(); },
    /** Account holder, shown next to the QR code */
    get accountName() { return env('SEPAY_ACCOUNT_NAME', ''); },
    /** NAPAS BIN; 970422 = MBBank */
    get bankBin() { return env('SEPAY_BANK_BIN', '970422'); },
    get bankName() { return env('SEPAY_BANK_NAME', 'MBBank'); },
    /** Prefix of the payment code, 2 to 5 letters, the same as in SePay's "Cấu trúc mã thanh toán" */
    get codePrefix() {
      const v = env('SEPAY_CODE_PREFIX', 'VE').trim().toUpperCase();
      if (!/^[A-Z]{2,5}$/.test(v)) throw new Error('Invalid SEPAY_CODE_PREFIX: expected 2 to 5 letters');
      return v;
    },
  },

  mail: {
    get host() { return env('MAIL_HOST', 'smtp.gmail.com'); },
    get port() { return Number(env('MAIL_PORT', '587')); },
    get username() { return env('MAIL_USERNAME', ''); },
    get password() { return env('MAIL_PASSWORD', ''); },
  },
};
