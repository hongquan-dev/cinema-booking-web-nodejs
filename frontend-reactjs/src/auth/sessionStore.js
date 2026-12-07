// In-memory session (server-confirmed user + role). Plain JS so non-React code (axios interceptor) can reset it.
import { clearAccessToken } from "../api/tokenStore.js";
import { anonymousSession, clearAuthStorage, loadingSession } from "./authLogic.js";

let session = loadingSession();
const listeners = new Set();

export const getSession = () => session;

export const setSession = (next) => {
  session = next;
  for (const listener of listeners) listener(session);
};

export const subscribeSession = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const defaultStorage = () => (typeof globalThis.localStorage === "undefined" ? null : globalThis.localStorage);

// Drops every piece of client auth state: in-memory token, session, auth-related storage keys.
export function resetClientAuth(storage = defaultStorage()) {
  clearAccessToken();
  clearAuthStorage(storage);
  setSession(anonymousSession());
}
