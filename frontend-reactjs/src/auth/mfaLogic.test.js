import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLoginPayload,
  cameFromMfaRedirect,
  classifyLoginError,
  isMfaSetupRequired,
  isValidOtpCode,
  LOGIN_ERROR,
  LOGIN_INVALID,
  LOGIN_LOCKED,
  LOGIN_MFA_REQUIRED,
  LOGIN_NETWORK,
  MFA_SETUP_REDIRECT,
  mfaSetupRedirectTarget,
  normalizeOtp,
} from "./mfaLogic.js";

const err = (status, data) => ({ response: { status, data } });

test("isValidOtpCode accepts exactly six digits (spaces allowed)", () => {
  for (const ok of ["123456", "000000", " 123 456 ", "123-456"]) assert.equal(isValidOtpCode(ok), true, ok);
  for (const bad of ["", "12345", "1234567", "12345a", "abcdef", null, undefined, 123456]) {
    assert.equal(isValidOtpCode(bad), false, String(bad));
  }
  assert.equal(normalizeOtp(" 12 34 56"), "123456");
});

test("classifyLoginError separates MFA_REQUIRED from bad credentials", () => {
  assert.equal(classifyLoginError(err(401, { message: "MFA code required", code: "MFA_REQUIRED" })), LOGIN_MFA_REQUIRED);
  assert.equal(classifyLoginError(err(401, { message: "Invalid username or password" })), LOGIN_INVALID);
  assert.equal(classifyLoginError(err(400, { message: "username is required" })), LOGIN_INVALID);
  assert.equal(classifyLoginError(err(429, { message: "Too many" })), LOGIN_LOCKED);
  assert.equal(classifyLoginError(err(503, { code: "MFA_UNAVAILABLE" })), LOGIN_ERROR);
  assert.equal(classifyLoginError({ request: {} }), LOGIN_NETWORK);
  assert.equal(classifyLoginError(new Error("x")), LOGIN_ERROR);
  // a 403 with the code is not mistaken for MFA_REQUIRED
  assert.equal(classifyLoginError(err(403, { code: "MFA_REQUIRED" })), LOGIN_ERROR);
});

test("buildLoginPayload adds the normalized otp only when given", () => {
  const creds = { username: "admin", password: "pw", rememberMe: false };
  assert.deepEqual(buildLoginPayload(creds), { username: "admin", password: "pw", rememberMe: false });
  assert.deepEqual(buildLoginPayload(creds, "123 456"), { username: "admin", password: "pw", rememberMe: false, otp: "123456" });
});

test("MFA_SETUP_REQUIRED redirect", () => {
  assert.equal(isMfaSetupRequired(err(403, { code: "MFA_SETUP_REQUIRED" })), true);
  assert.equal(isMfaSetupRequired(err(403, { message: "Forbidden" })), false);
  assert.equal(isMfaSetupRequired(err(401, { code: "MFA_SETUP_REQUIRED" })), false);
  assert.equal(mfaSetupRedirectTarget("/admin/users"), MFA_SETUP_REDIRECT);
  assert.equal(mfaSetupRedirectTarget("/admin/profile"), null);
  assert.equal(cameFromMfaRedirect("?mfa=required"), true);
  assert.equal(cameFromMfaRedirect(""), false);
});
