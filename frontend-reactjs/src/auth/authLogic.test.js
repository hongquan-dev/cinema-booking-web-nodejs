import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decideAccess,
  migrateLegacyStorage,
  clearAuthStorage,
  saveDisplayInfo,
  performLogout,
  initSession,
  isTransientAuthError,
  markSessionHint,
  clearSessionHint,
  hasSessionHint,
  SESSION_HINT_KEY,
  loadingSession,
  anonymousSession,
  authenticatedSession,
  ROLE_ADMIN,
} from "./authLogic.js";

const makeStorage = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
  };
};

// ---- decideAccess ----
test("decideAccess: loading session waits", () => {
  assert.equal(decideAccess(loadingSession()), "loading");
  assert.equal(decideAccess(loadingSession(), ROLE_ADMIN), "loading");
  assert.equal(decideAccess(undefined), "loading");
});

test("decideAccess: anonymous goes to login", () => {
  assert.equal(decideAccess(anonymousSession()), "login");
  assert.equal(decideAccess(anonymousSession(), ROLE_ADMIN), "login");
  assert.equal(decideAccess({ status: "authenticated", user: null }), "login");
});

test("decideAccess: authenticated user without role requirement is allowed", () => {
  assert.equal(decideAccess(authenticatedSession({ role: "ROLE_USER" })), "allow");
});

test("decideAccess: wrong role goes home, right role is allowed", () => {
  assert.equal(decideAccess(authenticatedSession({ role: "ROLE_USER" }), ROLE_ADMIN), "home");
  assert.equal(decideAccess(authenticatedSession({}), ROLE_ADMIN), "home");
  assert.equal(decideAccess(authenticatedSession({ role: ROLE_ADMIN }), ROLE_ADMIN), "allow");
});

test("decideAccess ignores a role written in localStorage", () => {
  globalThis.localStorage = makeStorage({ role: ROLE_ADMIN });
  try {
    assert.equal(decideAccess(anonymousSession(), ROLE_ADMIN), "login");
    assert.equal(decideAccess(authenticatedSession({ role: "ROLE_USER" }), ROLE_ADMIN), "home");
  } finally {
    delete globalThis.localStorage;
  }
});

// ---- storage migration / cleanup ----
test("migrateLegacyStorage removes the old accessToken and role, keeps the rest", () => {
  const storage = makeStorage({ accessToken: "old", role: ROLE_ADMIN, isSidebarOpen: "true", fullName: "A" });
  migrateLegacyStorage(storage);
  assert.equal(storage.getItem("accessToken"), null);
  assert.equal(storage.getItem("role"), null);
  assert.equal(storage.getItem("isSidebarOpen"), "true");
  assert.equal(storage.getItem("fullName"), "A");
});

test("migrateLegacyStorage tolerates missing or throwing storage", () => {
  assert.doesNotThrow(() => migrateLegacyStorage(null));
  assert.doesNotThrow(() =>
    migrateLegacyStorage({
      removeItem: () => {
        throw new Error("SecurityError");
      },
    }),
  );
});

test("clearAuthStorage removes auth and display keys only", () => {
  const storage = makeStorage({ accessToken: "x", role: "r", userId: "1", username: "u", fullName: "f", isSidebarOpen: "true" });
  clearAuthStorage(storage);
  assert.deepEqual([...storage.data.keys()], ["isSidebarOpen"]);
});

test("saveDisplayInfo writes display keys but never the role or token", () => {
  const storage = makeStorage();
  saveDisplayInfo(storage, { id: "7", username: "u", fullName: null, role: ROLE_ADMIN });
  assert.equal(storage.getItem("userId"), "7");
  assert.equal(storage.getItem("username"), "u");
  assert.equal(storage.getItem("fullName"), null);
  assert.equal(storage.getItem("role"), null);
  assert.equal(storage.getItem("accessToken"), null);
});

// ---- initSession ----
test("initSession: refresh then /me gives an authenticated session with the server role", async () => {
  const order = [];
  const s = await initSession({
    refresh: async () => {
      order.push("refresh");
      return "tok";
    },
    fetchMe: async () => {
      order.push("me");
      return { id: "1", role: ROLE_ADMIN };
    },
  });
  assert.deepEqual(order, ["refresh", "me"]);
  assert.deepEqual(s, authenticatedSession({ id: "1", role: ROLE_ADMIN }));
});

test("initSession: a failed refresh (no cookie) is anonymous and skips /me", async () => {
  let meCalled = false;
  const s = await initSession({
    refresh: async () => {
      throw Object.assign(new Error("401"), { response: { status: 401 } });
    },
    fetchMe: async () => {
      meCalled = true;
    },
  });
  assert.deepEqual(s, anonymousSession());
  assert.equal(meCalled, false);
});

test("initSession: a /me refused by the server (403) is anonymous", async () => {
  const s = await initSession({
    refresh: async () => "tok",
    fetchMe: async () => {
      throw Object.assign(new Error("403"), { response: { status: 403 } });
    },
  });
  assert.deepEqual(s, anonymousSession());
});

test("initSession: a 5xx or network failure is anonymous but marked transient (hint kept)", async () => {
  const s500 = await initSession({
    refresh: async () => "tok",
    fetchMe: async () => {
      throw Object.assign(new Error("500"), { response: { status: 500 } });
    },
  });
  assert.deepEqual(s500, { ...anonymousSession(), transient: true });
  const sNet = await initSession({
    refresh: async () => {
      throw new Error("Network Error");
    },
    fetchMe: async () => ({ id: "1", role: "ROLE_USER" }),
  });
  assert.equal(sNet.status, anonymousSession().status);
  assert.equal(sNet.transient, true);
});

test("initSession: without a session hint no request is sent", async () => {
  let calls = 0;
  const s = await initSession({
    hasSession: false,
    refresh: async () => {
      calls++;
      return "tok";
    },
    fetchMe: async () => {
      calls++;
      return { id: "1", role: "ROLE_USER" };
    },
  });
  assert.deepEqual(s, anonymousSession());
  assert.equal(calls, 0);
});

test("isTransientAuthError: only network, 5xx and 429 are transient", () => {
  assert.equal(isTransientAuthError(new Error("Network Error")), true);
  assert.equal(isTransientAuthError({ response: { status: 503 } }), true);
  assert.equal(isTransientAuthError({ response: { status: 429 } }), true);
  assert.equal(isTransientAuthError({ response: { status: 401 } }), false);
  assert.equal(isTransientAuthError({ response: { status: 403 } }), false);
});

// ---- session hint ----
test("session hint: mark / has / clear, value is a non-sensitive '1'", () => {
  const storage = makeStorage();
  assert.equal(hasSessionHint(storage), false);
  markSessionHint(storage);
  assert.equal(storage.getItem(SESSION_HINT_KEY), "1");
  assert.equal(hasSessionHint(storage), true);
  clearSessionHint(storage);
  assert.equal(hasSessionHint(storage), false);
});

test("session hint: a userId left by an older build counts; clearAuthStorage removes the hint", () => {
  assert.equal(hasSessionHint(makeStorage({ userId: "5" })), true);
  const storage = makeStorage({ hasSession: "1", userId: "5", theme: "dark" });
  clearAuthStorage(storage);
  assert.equal(hasSessionHint(storage), false);
  assert.deepEqual([...storage.data.keys()], ["theme"]);
});

test("session hint: tolerates missing or throwing storage", () => {
  const throwing = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("denied");
    },
    removeItem: () => {
      throw new Error("denied");
    },
  };
  assert.equal(hasSessionHint(null), false);
  assert.equal(hasSessionHint(throwing), false);
  assert.doesNotThrow(() => markSessionHint(throwing));
  assert.doesNotThrow(() => clearSessionHint(throwing));
});

// ---- performLogout ----
test("performLogout clears client state and goes to /login when the API succeeds", async () => {
  const events = [];
  await performLogout({
    callLogoutApi: async () => events.push("api"),
    clearClientState: () => events.push("clear"),
    navigate: (p) => events.push(`nav:${p}`),
  });
  assert.deepEqual(events, ["api", "clear", "nav:/login"]);
});

test("performLogout still clears token, user and storage when the API throws", async () => {
  const storage = makeStorage({ userId: "1", username: "u", fullName: "f", accessToken: "old", isSidebarOpen: "true" });
  let token = "in-memory";
  let user = { role: "ROLE_USER" };
  let navigatedTo = null;
  let reported = null;
  await performLogout({
    callLogoutApi: async () => {
      throw new Error("network down");
    },
    clearClientState: () => {
      token = null;
      user = null;
      clearAuthStorage(storage);
    },
    navigate: (p) => {
      navigatedTo = p;
    },
    onError: (e) => {
      reported = e.message;
    },
  });
  assert.equal(token, null);
  assert.equal(user, null);
  assert.deepEqual([...storage.data.keys()], ["isSidebarOpen"]);
  assert.equal(navigatedTo, "/login");
  assert.equal(reported, "network down");
});
