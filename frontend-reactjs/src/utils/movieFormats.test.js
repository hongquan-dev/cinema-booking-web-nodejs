import { test } from "node:test";
import assert from "node:assert/strict";
import { groupByMovie } from "./movieFormats.js";

const item = (id, roomType) => ({ movie: { id }, roomType, showtimes: [] });

test("a movie shown in several formats appears once, in first-seen order", () => {
    const result = groupByMovie([item("a", "2D"), item("a", "3D"), item("b", "2D")]);
    assert.deepEqual(result.map((m) => [m.id, m.formats]), [["a", ["2D", "3D"]], ["b", ["2D"]]]);
});

test("default format: 2D, else 3D, else IMAX, else any other", () => {
    const first = (...formats) => groupByMovie(formats.map((f) => item("a", f)))[0].formats[0];
    assert.equal(first("IMAX", "3D", "2D"), "2D");
    assert.equal(first("IMAX", "3D"), "3D");
    assert.equal(first("LASER CINEMA", "IMAX"), "IMAX");
    assert.equal(first("LASER CINEMA"), "LASER CINEMA");
});

test("handles missing input", () => {
    assert.deepEqual(groupByMovie(undefined), []);
    assert.deepEqual(groupByMovie([]), []);
});
