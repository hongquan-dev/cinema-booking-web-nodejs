// Pure auth decisions (no React, no axios) so they can be tested with `node --test`.

export const ROLE_ADMIN = "ROLE_ADMIN";

// Keys written by older builds that must not survive: the access token (OWASP A04-1) and the client-side role,
// which must never be trusted for authorization (OWASP A01-10).
export const LEGACY_AUTH_KEYS = ["accessToken", "refreshToken", "role"];

// Display-only profile data (name in the header, id for UI shortcuts). Never used to decide access.
export const DISPLAY_KEYS = ["userId", "username", "fullName"];

export const SESSION_LOADING = "loading";
export const SESSION_AUTHENTICATED = "authenticated";
export const SESSION_ANONYMOUS = "anonymous";

export const loadingSession = () => ({ status: SESSION_LOADING, user: null });
export const anonymousSession = () => ({ status: SESSION_ANONYMOUS, user: null });
export const authenticatedSession = (user) => ({ status: SESSION_AUTHENTICATED, user });

/**
 * Route guard decision. `session.user` must come from the server (GET /api/users/me), never from storage.
 * @returns "loading" (wait, render a spinner) | "login" (redirect to /login) | "home" (wrong role) | "allow"
 */
export function decideAccess(session, requiredRole) {
  if (!session || session.status === SESSION_LOADING) return "loading";
  if (session.status !== SESSION_AUTHENTICATED || !session.user) return "login";
  if (requiredRole && session.user.role !== requiredRole) return "home";
  return "allow";
}

const safeRemove = (storage, key) => {
  try {
    storage?.removeItem(key);
  } catch {
    // storage unavailable (private mode, disabled): nothing to remove
  }
};

// One-time migration at startup: drop the access token / role an older build persisted.
export function migrateLegacyStorage(storage) {
  for (const key of LEGACY_AUTH_KEYS) safeRemove(storage, key);
}

// Non-sensitive hint "a session probably exists" (value "1"): set after a successful login/refresh, removed on
// logout / refresh 401 / resetClientAuth. The page-load bootstrap only calls /api/auth/refresh when it is present,
// so anonymous visitors do not send a refresh request (and get a 401) on every page load.
export const SESSION_HINT_KEY = "hasSession";

const safeGet = (storage, key) => {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

export function markSessionHint(storage) {
  try {
    storage?.setItem(SESSION_HINT_KEY, "1");
  } catch {
    // storage unavailable: the next page load will simply not try to refresh
  }
}

export function clearSessionHint(storage) {
  safeRemove(storage, SESSION_HINT_KEY);
}

// The display key `userId` written by builds older than the hint also counts, so existing sessions survive the upgrade
export function hasSessionHint(storage) {
  return safeGet(storage, SESSION_HINT_KEY) === "1" || Boolean(safeGet(storage, "userId"));
}

// Removes every auth-related key (legacy + display-only + session hint); unrelated UI preferences are kept.
export function clearAuthStorage(storage) {
  for (const key of [...LEGACY_AUTH_KEYS, ...DISPLAY_KEYS, SESSION_HINT_KEY]) safeRemove(storage, key);
}

// Writes display-only profile data (used for greetings/avatars, never for authorization).
export function saveDisplayInfo(storage, user) {
  if (!storage || !user) return;
  const values = { userId: user.id, username: user.username, fullName: user.fullName };
  for (const [key, value] of Object.entries(values)) {
    try {
      if (value === undefined || value === null) storage.removeItem(key);
      else storage.setItem(key, String(value));
    } catch {
      // storage unavailable: display falls back to the in-memory session
    }
  }
}

// Network error, 5xx or 429: the session may still be valid, only the server could not confirm it right now
export function isTransientAuthError(error) {
  const status = error?.response?.status;
  return !status || status >= 500 || status === 429;
}

/**
 * Session bootstrap on page load: one refresh (HttpOnly cookie) then GET /api/users/me.
 * @param deps.hasSession boolean                  session hint present (default true); false = anonymous, no request
 * @param deps.refresh  () => Promise<string|null>  new access token (rejects when there is no valid cookie)
 * @param deps.fetchMe  () => Promise<user>         server profile, including `role`
 * @returns {Promise<{status, user, transient?}>} authenticated session, or anonymous on any failure
 *          (`transient: true` when the failure was a network/5xx/429 error, so the session hint should be kept)
 */
export async function initSession({ hasSession = true, refresh, fetchMe }) {
  if (!hasSession) return anonymousSession();
  try {
    const token = await refresh();
    if (!token) return anonymousSession();
    const user = await fetchMe();
    if (!user || !user.role) return anonymousSession();
    return authenticatedSession(user);
  } catch (error) {
    return isTransientAuthError(error) ? { ...anonymousSession(), transient: true } : anonymousSession();
  }
}

/**
 * Logout (OWASP A07-10): the client state is ALWAYS cleared (finally), even when the API call fails, then the user
 * is sent to /login.
 * @param deps.callLogoutApi () => Promise  server logout (revokes the refresh token and clears the cookie)
 * @param deps.clearClientState () => void  in-memory token + session + auth-related storage
 * @param deps.navigate (path) => void
 * @param deps.onError (error) => void      optional
 */
export async function performLogout({ callLogoutApi, clearClientState, navigate, onError }) {
  try {
    await callLogoutApi();
  } catch (error) {
    onError?.(error);
  } finally {
    clearClientState();
    navigate("/login");
  }
}
