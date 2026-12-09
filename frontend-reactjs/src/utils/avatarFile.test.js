import { test } from "node:test";
import assert from "node:assert/strict";
import { avatarFileError, AVATAR_TYPE_ERROR } from "./avatarFile.js";

const file = (type, size = 1000) => ({ type, size });

test("accepts JPEG, PNG and WebP within the size limit", () => {
  for (const t of ["image/jpeg", "image/png", "image/webp"]) assert.equal(avatarFileError(file(t), 5), null);
});

test("refuses formats the backend does not accept (AVIF, HEIC, GIF, ...)", () => {
  for (const t of ["image/avif", "image/heic", "image/gif", "image/bmp", "", "application/pdf"]) {
    assert.equal(avatarFileError(file(t), 5), AVATAR_TYPE_ERROR);
  }
});

test("refuses empty and too large files", () => {
  assert.match(avatarFileError(file("image/png", 0), 5), /trống/);
  assert.match(avatarFileError(null, 5), /trống/);
  assert.match(avatarFileError(file("image/png", 5 * 1024 * 1024 + 1), 5), /tối đa 5MB/);
  assert.equal(avatarFileError(file("image/png", 5 * 1024 * 1024), 5), null);
});
