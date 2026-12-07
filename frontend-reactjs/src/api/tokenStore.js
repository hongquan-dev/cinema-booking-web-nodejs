// OWASP A04-1: the access token lives ONLY in this module's memory (never localStorage/sessionStorage), so an XSS
// payload cannot read a persisted copy and a reload starts from the HttpOnly refresh cookie instead.
let accessToken = null;
const listeners = new Set();

const notify = () => {
  for (const listener of listeners) listener(accessToken);
};

export const getAccessToken = () => accessToken;

export const setAccessToken = (token) => {
  accessToken = token || null;
  notify();
};

export const clearAccessToken = () => {
  if (accessToken === null) return;
  accessToken = null;
  notify();
};

// Returns an unsubscribe function
export const subscribeAccessToken = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const tokenStore = { get: getAccessToken, set: setAccessToken, clear: clearAccessToken, subscribe: subscribeAccessToken };
export default tokenStore;
