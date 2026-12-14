import { API_BASE_URL, refreshAccessToken } from "./axiosClient";
import { getAccessToken } from "./tokenStore.js";
import { resetClientAuth } from "../auth/sessionStore.js";
import { createSseParser, reconnectDelay } from "../utils/sse.js";

// The server writes at least a ping every 25s: without anything for this long the connection is dead (Wi-Fi change...)
const SILENCE_TIMEOUT_MS = 60_000;

/**
 * Server-Sent Events over fetch. The browser's own EventSource cannot send the Authorization header, and the access
 * token must not go into the URL (it would end up in the server logs).
 * Reconnects by itself until the returned function is called. onOpen runs after EVERY (re)connection: events sent
 * while disconnected are lost, so the caller reloads its data there. onEvent receives { type, data (parsed JSON) }.
 */
export function openEventStream(path, { onOpen, onEvent }) {
  let closed = false;
  let failures = 0;
  let controller = null;
  let retryTimer = null;

  const read = async (body) => {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const parser = createSseParser(({ type, data }) => {
      if (!closed) onEvent({ type, data: JSON.parse(data) });
    });
    for (;;) {
      const silence = setTimeout(() => controller.abort(), SILENCE_TIMEOUT_MS);
      try {
        const { done, value } = await reader.read();
        if (done) return;
        parser.feed(decoder.decode(value, { stream: true }));
      } finally {
        clearTimeout(silence);
      }
    }
  };

  /** One connection, until it ends. Returns false when trying again is pointless. */
  const connectOnce = async () => {
    const token = getAccessToken();
    controller = new AbortController();
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { Accept: "text/event-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      cache: "no-store",
      signal: controller.signal,
    });
    if (response.status === 401) {
      failures++;
      try {
        await refreshAccessToken(token ?? "");
      } catch (error) {
        // same rule as axiosClient: only a rejected refresh cookie ends the session
        if (error.response?.status !== 401) throw error;
        if (!closed) resetClientAuth();
        return false;
      }
      return true;
    }
    if (response.status === 403 || response.status === 404) return false;
    if (!response.ok) throw new Error(`Event stream answered ${response.status}`);
    if (closed) return false;
    failures = 0;
    onOpen();
    await read(response.body);
    return true;
  };

  const run = async () => {
    let again = true;
    try {
      again = await connectOnce();
    } catch {
      failures++; // network error, server restarting, silence timeout
    }
    if (again && !closed) retryTimer = setTimeout(run, reconnectDelay(failures));
  };
  run();

  return () => {
    closed = true;
    clearTimeout(retryTimer);
    controller?.abort();
  };
}
