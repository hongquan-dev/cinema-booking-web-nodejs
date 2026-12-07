/**
 * OWASP A09-8: pure logic of the client error reporter (normalization, truncation, dedupe, rate limit).
 * The browser wiring (window.onerror, unhandledrejection, sendBeacon) lives in clientErrorReporter.js.
 *
 * Backend contract (POST /api/client-errors): public, body <= 8 KB, fields whitelisted to
 * { message, stack, url, component, userAgent }, text/plain accepted (sendBeacon), answers 204.
 */
export const LIMITS = Object.freeze({
  message: 500,
  stack: 4000,
  url: 300,
  component: 1500,
  userAgent: 300,
});
export const MAX_BODY_BYTES = 7 * 1024; // margin under the backend's 8 KB
export const MAX_REPORTS_PER_WINDOW = 5;
export const RATE_WINDOW_MS = 60_000;
export const DEDUPE_WINDOW_MS = 5 * 60_000;

const truncate = (value, max) => {
  if (value === undefined || value === null) return "";
  const text = String(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

// Strips ?query and #hash from every http(s) URL inside a text (vnp_* params, tokens in links...)
export function stripUrlParams(text) {
  if (typeof text !== "string") return "";
  // a trailing :line:col (stack frame position) is kept
  return text.replace(/(https?:\/\/[^\s?#)'"]+)[?#][^\s)'"]*/gi, (match, base) => {
    const position = match.match(/(:\d+){1,2}$/);
    return base + (position ? position[0] : "");
  });
}

// Only the pathname of a page URL is reported: query and hash may carry vnp_* params or tokens
export function toPathname(url) {
  if (typeof url !== "string" || !url) return "";
  try {
    return new URL(url, "http://local.invalid").pathname;
  } catch {
    return url.split(/[?#]/)[0];
  }
}

const byteLength = (text) => new TextEncoder().encode(text).length;

/**
 * Builds the whitelisted, truncated report body. Unknown fields are dropped.
 * @returns {{message, stack, url, component, userAgent}}
 */
export function normalizeReport({ message, stack, url, component, userAgent } = {}) {
  const report = {
    message: truncate(stripUrlParams(String(message ?? "")) || "Unknown error", LIMITS.message),
    stack: truncate(stripUrlParams(String(stack ?? "")), LIMITS.stack),
    url: truncate(toPathname(url), LIMITS.url),
    component: truncate(stripUrlParams(String(component ?? "")), LIMITS.component),
    userAgent: truncate(userAgent, LIMITS.userAgent),
  };
  // multi-byte text (Vietnamese) can exceed the byte budget: shorten the stack, then the component stack
  for (const field of ["stack", "component"]) {
    while (byteLength(JSON.stringify(report)) > MAX_BODY_BYTES && report[field].length > 0) {
      report[field] = report[field].slice(0, Math.floor(report[field].length / 2));
    }
  }
  return report;
}

// Same error = same message + first stack frame
export const reportKey = (report) => `${report.message}|${(report.stack || "").split("\n").slice(0, 2).join("|")}`;

/**
 * Throttle: drops duplicates seen within `dedupeMs` and allows at most `max` reports per `windowMs` (per tab).
 * @returns {(report) => boolean} true when the report may be sent (and records it)
 */
export function createReportGate({
  max = MAX_REPORTS_PER_WINDOW,
  windowMs = RATE_WINDOW_MS,
  dedupeMs = DEDUPE_WINDOW_MS,
  now = () => Date.now(),
} = {}) {
  let sentAt = [];
  const seen = new Map();
  return (report) => {
    const t = now();
    sentAt = sentAt.filter((at) => t - at < windowMs);
    for (const [key, at] of seen) if (t - at >= dedupeMs) seen.delete(key);
    const key = reportKey(report);
    if (seen.has(key) || sentAt.length >= max) return false;
    seen.set(key, t);
    sentAt.push(t);
    return true;
  };
}

// Extracts message/stack from whatever was thrown or rejected (Error, string, object...)
export function describeError(reason) {
  if (reason instanceof Error) return { message: `${reason.name}: ${reason.message}`, stack: reason.stack || "" };
  if (typeof reason === "string") return { message: reason, stack: "" };
  if (reason && typeof reason === "object" && typeof reason.message === "string") {
    return { message: reason.message, stack: typeof reason.stack === "string" ? reason.stack : "" };
  }
  return { message: "Non-error value thrown", stack: "" };
}

/**
 * Sends a body as text/plain (CORS-safelisted, accepted by the backend for sendBeacon).
 * Prefers navigator.sendBeacon, falls back to fetch keepalive. Never throws.
 */
export function sendReport(endpoint, report, { navigatorRef = globalThis.navigator, fetchRef = globalThis.fetch } = {}) {
  const body = JSON.stringify(report);
  try {
    if (navigatorRef?.sendBeacon && typeof Blob !== "undefined") {
      if (navigatorRef.sendBeacon(endpoint, new Blob([body], { type: "text/plain;charset=UTF-8" }))) return true;
    }
  } catch {
    // fall through to fetch
  }
  try {
    fetchRef?.(endpoint, {
      method: "POST",
      body,
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      keepalive: true,
      credentials: "omit",
    })?.catch?.(() => {});
    return Boolean(fetchRef);
  } catch {
    return false;
  }
}
