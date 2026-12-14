import { test } from "node:test";
import assert from "node:assert/strict";
import { configuredShowDates, formatShowDate, localDateString } from "./showDates.js";

test("localDateString uses the local calendar day", () => {
    assert.equal(localDateString(new Date(2026, 11, 10, 0, 5)), "2026-12-10");
    assert.equal(localDateString(new Date(2026, 0, 3, 23, 59)), "2026-01-03");
});

test("formatShowDate builds the date chip from a local calendar date", () => {
    assert.deepEqual(formatShowDate("2026-12-10", "id-1"), {
        id: "id-1", month: "Th. 12", day: "10", weekday: "Thứ năm", fullDate: "2026-12-10", display: "10-12-2026", active: false,
    });
    assert.equal(formatShowDate("2026-12-13").weekday, "Chủ nhật");
});

test("configured dates: ascending, without duplicates", () => {
    const rows = ["2026-12-15", "2026-12-12", "2026-12-14", "2026-12-12"].map((showDate, i) => ({ id: `id-${i}`, showDate }));
    const result = configuredShowDates(rows);
    assert.deepEqual(result.map((d) => d.fullDate), ["2026-12-12", "2026-12-14", "2026-12-15"]);
    assert.equal(result[0].id, "id-1");
});

test("configured dates: past dates are kept, the admin manages the list", () => {
    assert.deepEqual(configuredShowDates([{ id: "a", showDate: "2020-01-02" }]).map((d) => d.display), ["02-01-2020"]);
});

test("configured dates: handles missing input", () => {
    assert.deepEqual(configuredShowDates(null), []);
    assert.deepEqual(configuredShowDates([]), []);
    assert.deepEqual(configuredShowDates([null, {}]), []);
});
