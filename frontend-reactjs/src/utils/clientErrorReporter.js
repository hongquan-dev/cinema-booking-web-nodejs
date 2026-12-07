// OWASP A09-8: browser wiring of the client error reporter (see clientErrorReport.js for the pure logic).
import { createReportGate, describeError, normalizeReport, sendReport } from "./clientErrorReport.js";

const env = import.meta.env || {};
// same base URL as src/api/axiosClient.js
const API_BASE_URL = env.VITE_API_URL || "http://localhost:8080";
const ENDPOINT = `${API_BASE_URL.replace(/\/+$/, "")}/api/client-errors`;
// Dev errors are already visible in the console/overlay: only production builds report
const ENABLED = Boolean(env.PROD);

const gate = createReportGate();

export function reportClientError(reason, { component } = {}) {
  if (!ENABLED || typeof window === "undefined") return;
  try {
    const { message, stack } = describeError(reason);
    const report = normalizeReport({
      message,
      stack,
      url: window.location?.href,
      component,
      userAgent: window.navigator?.userAgent,
    });
    if (gate(report)) sendReport(ENDPOINT, report);
  } catch {
    // reporting must never break the page
  }
}

let installed = false;
export function installClientErrorReporting() {
  if (installed || !ENABLED || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (event) => {
    // resource load errors (img/script) have no `error` and are not reported
    if (!event.error && !event.message) return;
    reportClientError(event.error || event.message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    reportClientError(event.reason);
  });
}
