import axios from "axios";
import { getAccessToken, setAccessToken } from "./tokenStore.js";
import { resetClientAuth } from "../auth/sessionStore.js";
import { markSessionHint } from "../auth/authLogic.js";
import { isMfaSetupRequired, mfaSetupRedirectTarget } from "../auth/mfaLogic.js";

export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8080";

// OWASP A04-1: the refresh token is an HttpOnly cookie (Path=/api/auth) set by the backend, never readable here.
// withCredentials lets the browser store it from /api/auth/login and send it to /api/auth/refresh and /logout.
const axiosClient = axios.create({
  baseURL: API_BASE_URL, // Backend URL
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// Add a request interceptor
axiosClient.interceptors.request.use(
  (config) => {
    // OWASP A04-1: the access token is kept in memory only (tokenStore), never in localStorage
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// One refresh at a time: concurrent 401s wait for the same refresh call.
// The backend ROTATES the refresh cookie and treats a replayed old one as theft (all sessions revoked), so tabs
// must not refresh in parallel either: a cross-tab lock serializes them, so the next tab only starts its refresh
// once the previous one has received (and the browser stored) the rotated cookie. Inside a tab, a caller that
// waited reuses the access token just stored in memory instead of refreshing again.
let refreshPromise = null;
// Also used by authApi.refresh (auto-login) so every refresh in the app goes through the same lock.
export const refreshAccessToken = (failedToken) => {
  if (!refreshPromise) {
    const doRefresh = async () => {
      const current = getAccessToken();
      if (current && current !== failedToken) return current;
      const res = await axios.post(`${API_BASE_URL}/api/auth/refresh`, null, { timeout: 15000, withCredentials: true });
      const { accessToken } = res.data;
      setAccessToken(accessToken);
      // session hint for the next page load (see authLogic.SESSION_HINT_KEY); cleared by resetClientAuth
      markSessionHint(typeof localStorage === "undefined" ? null : localStorage);
      return accessToken;
    };
    refreshPromise = (navigator.locks ? navigator.locks.request("auth-refresh", doRefresh) : doRefresh()).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
};

// Add a response interceptor
// OWASP A10-1/A10-13: the backend answers 401 only for a missing/invalid token (400/404/500/503 keep their own
// code), so only a real 401 triggers ONE refresh + ONE retry. The request was refused by the security layer before
// reaching any handler, so resending it once is safe. Any other status is passed to the caller unchanged.
axiosClient.interceptors.response.use(
  (response) => {
    return response.data;
  },
  async (error) => {
    const originalRequest = error.config;
    if (!originalRequest) return Promise.reject(error);

    // login, refresh and signup answer 401 for bad credentials (and login 401 MFA_REQUIRED): never refresh for them. Logout does refresh + retry,
    // so an expired access token still revokes the session server-side and clears the HttpOnly cookie.
    if (/\/api\/auth\/(login|refresh|signup)/.test(originalRequest.url || "")) {
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      let accessToken;
      try {
        const failedToken = (originalRequest.headers?.Authorization || "").replace(/^Bearer /, "");
        accessToken = await refreshAccessToken(failedToken);
      } catch (refreshError) {
        // A missing or rejected (401) refresh cookie ends the session; a network/server error during refresh keeps it
        if (refreshError.response?.status === 401) resetClientAuth();
        return Promise.reject(refreshError);
      }

      // Update authorization header and retry original request (once: _retry stays true)
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;
      return axiosClient(originalRequest);
    }
    // OWASP A07-9: ADMIN_MFA_REQUIRED=true and this admin has no MFA yet -> admin profile page (2FA section)
    if (isMfaSetupRequired(error) && typeof window !== "undefined") {
      const target = mfaSetupRedirectTarget(window.location.pathname);
      if (target) window.location.assign(target);
    }
    return Promise.reject(error);
  },
);

export default axiosClient;
