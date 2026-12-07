import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeReport,
  toPathname,
  stripUrlParams,
  createReportGate,
  describeError,
  sendReport,
  LIMITS,
  MAX_BODY_BYTES,
} from "./clientErrorReport.js";

test("toPathname keeps only the path (no query/hash with vnp_* or tokens)", () => {
  assert.equal(toPathname("https://site.vn/payment/result?vnp_SecureHash=abc&vnp_Amount=1#x"), "/payment/result");
  assert.equal(toPathname("/reset-password?token=secret"), "/reset-password");
  assert.equal(toPathname(undefined), "");
});

test("stripUrlParams removes query/hash from URLs inside text", () => {
  assert.equal(
    stripUrlParams("at f (https://site.vn/assets/a.js?v=1:2:3)\nsee https://x.vn/p#token=abc end"),
    "at f (https://site.vn/assets/a.js:2:3)\nsee https://x.vn/p end",
  );
});

test("normalizeReport whitelists fields, truncates and uses the pathname", () => {
  const r = normalizeReport({
    message: "m".repeat(2000),
    stack: "s".repeat(10000),
    url: "https://site.vn/a/b?token=1",
    component: "c",
    userAgent: "ua",
    cookie: "secret",
    token: "x",
  });
  assert.deepEqual(Object.keys(r).sort(), ["component", "message", "stack", "url", "userAgent"]);
  assert.equal(r.message.length, LIMITS.message);
  assert.ok(r.stack.length <= LIMITS.stack);
  assert.equal(r.url, "/a/b");
  assert.ok(new TextEncoder().encode(JSON.stringify(r)).length <= MAX_BODY_BYTES);
});

test("normalizeReport stays under the byte budget with multi-byte text", () => {
  const r = normalizeReport({ message: "lỗi", stack: "ệ".repeat(4000), component: "ữ".repeat(1500), userAgent: "ua" });
  assert.ok(new TextEncoder().encode(JSON.stringify(r)).length <= MAX_BODY_BYTES);
  assert.equal(normalizeReport({}).message, "Unknown error");
});

test("gate drops duplicates and allows at most 5 reports per minute", () => {
  let t = 0;
  const gate = createReportGate({ now: () => t });
  const rep = (i) => ({ message: `e${i}`, stack: "" });
  assert.equal(gate(rep(1)), true);
  assert.equal(gate(rep(1)), false); // duplicate
  for (let i = 2; i <= 5; i++) assert.equal(gate(rep(i)), true);
  assert.equal(gate(rep(6)), false); // 6th in the window
  t = 61_000;
  assert.equal(gate(rep(6)), true); // new window
  assert.equal(gate(rep(1)), false); // still deduplicated (5 min)
  t = 61_000 + 5 * 60_000;
  assert.equal(gate(rep(1)), true);
});

test("describeError handles Error, string, objects and junk", () => {
  const e = new TypeError("bad");
  assert.equal(describeError(e).message, "TypeError: bad");
  assert.equal(describeError("str").message, "str");
  assert.equal(describeError({ message: "obj" }).message, "obj");
  assert.equal(describeError(undefined).message, "Non-error value thrown");
});

test("sendReport prefers sendBeacon and falls back to fetch keepalive (text/plain)", async () => {
  const beaconCalls = [];
  const ok = sendReport("https://api/x", { message: "m" }, {
    navigatorRef: { sendBeacon: (url, blob) => beaconCalls.push([url, blob.type]) && true },
    fetchRef: () => assert.fail("fetch must not be used"),
  });
  assert.equal(ok, true);
  assert.deepEqual(beaconCalls, [["https://api/x", "text/plain;charset=utf-8"]]);

  const fetchCalls = [];
  sendReport("https://api/x", { message: "m" }, {
    navigatorRef: { sendBeacon: () => false },
    fetchRef: (url, init) => {
      fetchCalls.push([url, init]);
      return Promise.resolve();
    },
  });
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0][1].keepalive, true);
  assert.equal(fetchCalls[0][1].headers["Content-Type"], "text/plain;charset=UTF-8");
  assert.equal(JSON.parse(fetchCalls[0][1].body).message, "m");
  assert.equal(sendReport("u", {}, { navigatorRef: null, fetchRef: () => { throw new Error("x"); } }), false);
});
