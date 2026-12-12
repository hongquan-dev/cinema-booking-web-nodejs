import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCheckinUrl, checkinErrorMessage, formatHm, normalizeShortCode, parseCheckinPayload } from "./checkin.js";

const ORIGIN = "https://rapchieuphim.site";
const TOKEN = "abcDEF123_-".repeat(4).slice(0, 43);

test("the QR URL round-trips to the token", () => {
    const url = buildCheckinUrl(TOKEN, ORIGIN);
    assert.equal(url, `${ORIGIN}/checkin?t=${TOKEN}`);
    assert.deepEqual(parseCheckinPayload(url, ORIGIN), { token: TOKEN });
});

test("bare tokens and 6-digit codes are accepted", () => {
    assert.deepEqual(parseCheckinPayload(TOKEN, ORIGIN), { token: TOKEN });
    assert.deepEqual(parseCheckinPayload(" 123 456 ", ORIGIN), { code: "123456" });
    assert.equal(normalizeShortCode("12345"), null);
    assert.equal(normalizeShortCode("12a456"), null);
});

test("QR codes of other sites or paths are refused", () => {
    assert.equal(parseCheckinPayload(`https://evil.example/checkin?t=${TOKEN}`, ORIGIN), null);
    assert.equal(parseCheckinPayload(`${ORIGIN}/login?t=${TOKEN}`, ORIGIN), null);
    assert.equal(parseCheckinPayload(`${ORIGIN}/checkin?t=short`, ORIGIN), null);
    assert.equal(parseCheckinPayload("hello", ORIGIN), null);
    assert.equal(parseCheckinPayload("javascript:alert(1)", ORIGIN), null);
});

test("formatHm reads local date-times without time-zone shifts", () => {
    assert.equal(formatHm("2026-12-13T19:05:00"), "19:05");
    assert.equal(formatHm(null), "");
});

test("too-early errors show the opening time", () => {
    const error = { response: { status: 409, data: { code: "CHECKIN_TOO_EARLY", opensAt: "2026-12-13T19:00:00" } } };
    assert.match(checkinErrorMessage(error), /19:00/);
    const wrongUser = { response: { status: 403, data: { code: "CHECKIN_WRONG_USER", message: "x" } } };
    assert.match(checkinErrorMessage(wrongUser), /không thuộc tài khoản/);
});
