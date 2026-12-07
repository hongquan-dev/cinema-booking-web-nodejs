import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getErrorMessage,
  getErrorCode,
  isDisplayableMessage,
  DEFAULT_ERROR_MESSAGE,
  RATE_LIMIT_MESSAGE,
  NETWORK_ERROR_MESSAGE,
  ERROR_CODE_MESSAGES,
} from "./errorMessage.js";

const httpError = (status, data) => ({ response: { status, data } });

test("4xx short string message is shown", () => {
  assert.equal(getErrorMessage(httpError(400, { message: "Ghế đã được đặt" })), "Ghế đã được đặt");
  assert.equal(getErrorMessage(httpError(409, "Suất chiếu đã kết thúc")), "Suất chiếu đã kết thúc");
});

test("5xx always falls back, even with a readable message", () => {
  assert.equal(getErrorMessage(httpError(500, { message: "Ghế đã được đặt" }), "Lỗi riêng"), "Lỗi riêng");
  assert.equal(getErrorMessage(httpError(503, "x")), DEFAULT_ERROR_MESSAGE);
});

test("network error gives the generic connection message; unknown errors the fallback", () => {
  assert.equal(getErrorMessage({ request: {}, message: "Network Error" }), NETWORK_ERROR_MESSAGE);
  assert.equal(getErrorMessage(new Error("boom"), "fb"), "fb");
  assert.equal(getErrorMessage(undefined), DEFAULT_ERROR_MESSAGE);
});

test("429 gives the rate limit message", () => {
  assert.equal(getErrorMessage(httpError(429, { message: "Too many" })), RATE_LIMIT_MESSAGE);
});

test("objects, arrays, HTML, stacks and internal details are never shown", () => {
  const fb = "fb";
  assert.equal(getErrorMessage(httpError(400, { message: ["a", "b"] }), fb), fb);
  assert.equal(getErrorMessage(httpError(400, { message: { detail: "x" } }), fb), fb);
  assert.equal(getErrorMessage(httpError(404, "<!DOCTYPE html><html><body>Not found</body></html>"), fb), fb);
  assert.equal(getErrorMessage(httpError(400, "Error: x\n    at foo (/app/main.js:1:2)"), fb), fb);
  assert.equal(getErrorMessage(httpError(400, { message: "QueryFailedError: duplicate key value violates constraint" }), fb), fb);
  assert.equal(getErrorMessage(httpError(400, { message: "x".repeat(201) }), fb), fb);
  assert.equal(getErrorMessage(httpError(400, { message: "   " }), fb), fb);
  assert.equal(getErrorMessage(httpError(400, null), fb), fb);
});

test("known codes are translated to Vietnamese", () => {
  assert.equal(
    getErrorMessage(httpError(403, { code: "EMAIL_NOT_VERIFIED", message: "Email not verified" })),
    ERROR_CODE_MESSAGES.EMAIL_NOT_VERIFIED,
  );
  assert.equal(
    getErrorMessage(httpError(403, { code: "ADMIN_CANNOT_BOOK", message: "Admins cannot book" })),
    ERROR_CODE_MESSAGES.ADMIN_CANNOT_BOOK,
  );
  assert.equal(getErrorCode(httpError(403, { code: "ADMIN_CANNOT_BOOK" })), "ADMIN_CANNOT_BOOK");
  assert.equal(getErrorCode(httpError(403, { code: 5 })), null);
  assert.equal(getErrorCode(new Error("x")), null);
});

test("known English backend messages are translated", () => {
  assert.equal(getErrorMessage(httpError(400, { message: "Old password is incorrect" })), "Mật khẩu cũ không chính xác");
  assert.equal(getErrorMessage(httpError(409, { message: "Email already exists in the system" })), "Email đã có người sử dụng");
});

test("isDisplayableMessage", () => {
  assert.equal(isDisplayableMessage("Ghế không hợp lệ"), true);
  assert.equal(isDisplayableMessage("<b>x</b>"), false);
  assert.equal(isDisplayableMessage(42), false);
});

test("MFA codes are translated (OWASP A07-9)", async () => {
  const { getErrorMessage, ERROR_CODE_MESSAGES } = await import("./errorMessage.js");
  const e = (status, data) => ({ response: { status, data } });
  assert.equal(getErrorMessage(e(403, { code: "MFA_SETUP_REQUIRED", message: "x" })), ERROR_CODE_MESSAGES.MFA_SETUP_REQUIRED);
  assert.equal(getErrorMessage(e(401, { code: "MFA_REQUIRED", message: "MFA code required" })), ERROR_CODE_MESSAGES.MFA_REQUIRED);
  assert.equal(getErrorMessage(e(400, { message: "Invalid authentication code" })), "Mã xác thực không đúng");
});
