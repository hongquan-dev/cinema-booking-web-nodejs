import { test } from "node:test";
import assert from "node:assert/strict";
import { formatCountdown, formatShowtime, remainingSeconds } from "./pendingOrder.js";

test("remainingSeconds counts down to the deadline and never goes negative", () => {
  const now = new Date("2026-12-10T09:30:00").getTime();
  assert.equal(remainingSeconds("2026-12-10T09:45:00", now), 900);
  assert.equal(remainingSeconds("2026-12-10T09:29:00", now), 0);
  assert.equal(remainingSeconds(null, now), 0);
  assert.equal(remainingSeconds("not a date", now), 0);
});

test("formatCountdown pads minutes and seconds", () => {
  assert.equal(formatCountdown(125), "02:05");
  assert.equal(formatCountdown(0), "00:00");
  assert.equal(formatCountdown(-3), "00:00");
});

test("formatShowtime shows time then date", () => {
  assert.equal(formatShowtime("2026-12-10T09:30:00"), "09:30 - 10/12/2026");
  assert.equal(formatShowtime(""), "");
});
