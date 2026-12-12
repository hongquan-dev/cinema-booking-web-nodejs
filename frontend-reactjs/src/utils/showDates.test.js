import { test } from "node:test";
import assert from "node:assert/strict";
import { formatShowDate, homeShowDates, localDateString, upcomingShowDates } from "./showDates.js";

const dates = ["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"].map((fullDate) => ({ fullDate }));

test("localDateString uses the local calendar day", () => {
    assert.equal(localDateString(new Date(2026, 11, 10, 0, 5)), "2026-12-10");
    assert.equal(localDateString(new Date(2026, 0, 3, 23, 59)), "2026-01-03");
});

test("drops dates before today and keeps today", () => {
    assert.deepEqual(upcomingShowDates(dates, "2026-12-10").map((d) => d.fullDate), ["2026-12-10", "2026-12-11", "2026-12-12"]);
});

test("keeps every date when none has passed", () => {
    assert.equal(upcomingShowDates(dates, "2026-12-01").length, 4);
});

test("keeps the last date when all have passed", () => {
    assert.deepEqual(upcomingShowDates(dates, "2026-12-20").map((d) => d.fullDate), ["2026-12-12"]);
});

test("handles missing input", () => {
    assert.deepEqual(upcomingShowDates(null), []);
    assert.deepEqual(upcomingShowDates([]), []);
});

test("formatShowDate builds the date chip from a local calendar date", () => {
    assert.deepEqual(formatShowDate("2026-12-10", "id-1"), {
        id: "id-1", month: "Th. 12", day: "10", weekday: "Thứ năm", fullDate: "2026-12-10", display: "10-12-2026", active: false,
    });
    assert.equal(formatShowDate("2026-12-13").weekday, "Chủ nhật");
});

test("home page dates: today first, then the later show dates in order", () => {
    const configured = ["2026-12-15", "2026-12-12", "2026-12-14", "2026-12-13", "2026-12-14"].map((d, i) => formatShowDate(d, `id-${i}`));
    const result = homeShowDates(configured, "2026-12-13");
    assert.deepEqual(result.map((d) => d.fullDate), ["2026-12-13", "2026-12-14", "2026-12-15"]);
    assert.equal(result[0].id, "id-3"); // today's configured chip is reused
});

test("home page dates: today is shown even when it is not configured", () => {
    assert.deepEqual(homeShowDates([formatShowDate("2026-12-20")], "2026-12-13").map((d) => d.fullDate), ["2026-12-13", "2026-12-20"]);
    assert.deepEqual(homeShowDates([formatShowDate("2026-12-01")], "2026-12-13").map((d) => d.fullDate), ["2026-12-13"]);
    assert.deepEqual(homeShowDates(null, "2026-12-13").map((d) => d.fullDate), ["2026-12-13"]);
});
