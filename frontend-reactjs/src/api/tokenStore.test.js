import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import tokenStore, { getAccessToken, setAccessToken, clearAccessToken, subscribeAccessToken } from "./tokenStore.js";

const makeSpyStorage = () => {
  const calls = [];
  const handler = (name) => (...args) => {
    calls.push([name, ...args]);
    return null;
  };
  return {
    calls,
    getItem: handler("getItem"),
    setItem: handler("setItem"),
    removeItem: handler("removeItem"),
    clear: handler("clear"),
    key: handler("key"),
    length: 0,
  };
};

let local;
let session;
beforeEach(() => {
  local = makeSpyStorage();
  session = makeSpyStorage();
  globalThis.localStorage = local;
  globalThis.sessionStorage = session;
  clearAccessToken();
});
afterEach(() => {
  delete globalThis.localStorage;
  delete globalThis.sessionStorage;
});

test("set/get/clear keep the token in memory only", () => {
  assert.equal(getAccessToken(), null);
  setAccessToken("abc.def.ghi");
  assert.equal(getAccessToken(), "abc.def.ghi");
  assert.equal(tokenStore.get(), "abc.def.ghi");
  clearAccessToken();
  assert.equal(getAccessToken(), null);
  assert.deepEqual(local.calls, []);
  assert.deepEqual(session.calls, []);
});

test("falsy tokens are stored as null", () => {
  setAccessToken("");
  assert.equal(getAccessToken(), null);
  setAccessToken(undefined);
  assert.equal(getAccessToken(), null);
});

test("subscribers are notified and can unsubscribe", () => {
  const seen = [];
  const unsubscribe = subscribeAccessToken((t) => seen.push(t));
  setAccessToken("t1");
  clearAccessToken();
  clearAccessToken(); // no-op: already empty
  unsubscribe();
  setAccessToken("t2");
  assert.deepEqual(seen, ["t1", null]);
  assert.deepEqual(local.calls, []);
});
