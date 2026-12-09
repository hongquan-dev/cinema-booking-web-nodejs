import { test } from "node:test";
import assert from "node:assert/strict";
import { toPriceFormat } from "./priceFormat.js";

test("prefixes formats that start with a digit", () => {
    assert.equal(toPriceFormat("2D"), "_2D");
    assert.equal(toPriceFormat("3d"), "_3D");
});

test("keeps named formats as the enum value", () => {
    assert.equal(toPriceFormat("IMAX"), "IMAX");
    assert.equal(toPriceFormat("SCREENX"), "SCREENX");
    assert.equal(toPriceFormat("LASER CINEMA"), "LASER_CINEMA");
    assert.equal(toPriceFormat("GOLD CLASS"), "GOLD_CLASS");
});

test("returns an empty string for a missing format", () => {
    assert.equal(toPriceFormat(undefined), "");
});
