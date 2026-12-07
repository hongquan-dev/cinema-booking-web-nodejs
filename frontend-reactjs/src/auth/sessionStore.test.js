import { test } from "node:test";
import assert from "node:assert/strict";
import { getSession, setSession, subscribeSession, resetClientAuth } from "./sessionStore.js";
import { getAccessToken, setAccessToken } from "../api/tokenStore.js";
import { authenticatedSession } from "./authLogic.js";

const makeStorage = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
};

test("session starts loading", () => {
  assert.equal(getSession().status, "loading");
});

test("resetClientAuth drops token, session and auth storage keys", () => {
  const storage = makeStorage({ accessToken: "old", role: "ROLE_ADMIN", userId: "1", hasSession: "1", isSidebarOpen: "true" });
  const seen = [];
  const unsubscribe = subscribeSession((s) => seen.push(s.status));
  setAccessToken("tok");
  setSession(authenticatedSession({ role: "ROLE_USER" }));
  resetClientAuth(storage);
  unsubscribe();
  assert.equal(getAccessToken(), null);
  assert.equal(getSession().status, "anonymous");
  assert.deepEqual([...storage.data.keys()], ["isSidebarOpen"]);
  assert.deepEqual(seen, ["authenticated", "anonymous"]);
});

test("resetClientAuth works without any storage", () => {
  delete globalThis.localStorage;
  assert.doesNotThrow(() => resetClientAuth());
});
