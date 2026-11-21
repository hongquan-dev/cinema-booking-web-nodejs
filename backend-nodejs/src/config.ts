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
  /** spring.servlet.multipart.max-file-size */
  get maxFileSizeBytes() { return Number(env('MAX_FILE_SIZE_MB', '5')) * 1024 * 1024; },

  db: {
    get host() { return env('DB_HOST', 'localhost'); },
    get port() { return Number(env('DB_PORT', '5432')); },
    get name() { return env('DB_NAME', 'cinema_booking_db'); },
    get username() { return env('DB_USERNAME', 'postgres'); },
    get password() { return env('DB_PASSWORD'); },
    get logging() { return env('DB_LOGGING', 'false') === 'true'; },
  },

  cloudinary: {
    get cloudName() { return env('CLOUDINARY_CLOUD_NAME'); },
    get apiKey() { return env('CLOUDINARY_API_KEY'); },
    get apiSecret() { return env('CLOUDINARY_API_SECRET'); },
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

  mail: {
    get host() { return env('MAIL_HOST', 'smtp.gmail.com'); },
    get port() { return Number(env('MAIL_PORT', '587')); },
    get username() { return env('MAIL_USERNAME', ''); },
    get password() { return env('MAIL_PASSWORD', ''); },
  },
};
