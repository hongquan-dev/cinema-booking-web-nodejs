import { test } from "node:test";
import assert from "node:assert/strict";
import { checkApiUrlSecurity } from "./buildChecks.js";

test("production build with a remote http API fails with a clear message", () => {
  const msg = checkApiUrlSecurity({ apiUrl: "http://api.example.com", mode: "production" });
  assert.match(msg, /VITE_API_URL/);
  assert.match(msg, /https:\/\//);
  assert.match(msg, /VITE_ALLOW_INSECURE_API=true/);
  assert.ok(checkApiUrlSecurity({ apiUrl: "HTTP://10.0.0.5:8080", mode: "production" }));
});

test("https, localhost and 127.0.0.1 are accepted", () => {
  for (const apiUrl of ["https://api.example.com", "http://localhost:8080", "http://127.0.0.1:8082", "http://[::1]:8080", "http://app.localhost"]) {
    assert.equal(checkApiUrlSecurity({ apiUrl, mode: "production" }), null, apiUrl);
  }
});

test("other modes and the explicit override skip the check", () => {
  assert.equal(checkApiUrlSecurity({ apiUrl: "http://api.example.com", mode: "development" }), null);
  assert.equal(checkApiUrlSecurity({ apiUrl: "http://api.example.com", mode: "production", allowInsecure: "true" }), null);
  assert.equal(checkApiUrlSecurity({ apiUrl: "http://api.example.com", mode: "production", allowInsecure: " TRUE " }), null);
  assert.ok(checkApiUrlSecurity({ apiUrl: "http://api.example.com", mode: "production", allowInsecure: "1" }));
});

test("a host like localhost.evil.com is not treated as local", () => {
  assert.ok(checkApiUrlSecurity({ apiUrl: "http://localhost.evil.com", mode: "production" }));
});
