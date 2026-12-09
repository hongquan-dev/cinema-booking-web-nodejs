import { test } from "node:test";
import assert from "node:assert/strict";
import { formatShowDate, localDateString, upcomingShowDates } from "./showDates.js";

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
