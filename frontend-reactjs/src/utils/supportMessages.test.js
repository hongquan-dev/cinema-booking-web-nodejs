import { test } from "node:test";
import assert from "node:assert/strict";
import {
  badgeText, customerName, formatMessageTime, lastIncomingId, mergeLatestPage, mergeMessages, messagePreview, supportImageError,
} from "./supportMessages.js";

const msg = (id, senderRole = "USER") => ({ id, senderRole, content: `m${id}` });
const ids = (messages) => messages.map((m) => m.id);

test("mergeMessages removes duplicates and keeps the id order", () => {
  assert.deepEqual(ids(mergeMessages([msg(1), msg(3)], [msg(3), msg(2)])), [1, 2, 3]);
});

test("mergeLatestPage keeps the older messages already loaded when the pages meet", () => {
  const page = { messages: [msg(1), msg(2), msg(3)], hasMore: false };
  const merged = mergeLatestPage(page, { messages: [msg(3), msg(4)], hasMore: true });
  assert.deepEqual(ids(merged.messages), [1, 2, 3, 4]);
  assert.equal(merged.hasMore, false);
});

test("mergeLatestPage never leaves a hole after a long disconnection", () => {
  const latest = { messages: [msg(50), msg(51)], hasMore: true };
  assert.equal(mergeLatestPage({ messages: [msg(1)], hasMore: false }, latest), latest);
});

test("mergeLatestPage accepts an empty conversation", () => {
  const empty = { messages: [], hasMore: false };
  assert.deepEqual(mergeLatestPage(empty, empty), empty);
  assert.deepEqual(ids(mergeLatestPage({ messages: [msg(1)], hasMore: false }, empty).messages), [1]);
});

test("lastIncomingId only looks at the other side", () => {
  const messages = [msg(1, "USER"), msg(2, "ADMIN"), msg(3, "USER")];
  assert.equal(lastIncomingId(messages, "USER"), 2);
  assert.equal(lastIncomingId(messages, "ADMIN"), 3);
  assert.equal(lastIncomingId([], "USER"), 0);
});

test("formatMessageTime shows the date only for another day", () => {
  const now = new Date(2026, 11, 14, 12, 0);
  assert.equal(formatMessageTime("2026-12-14T09:05:30", now), "09:05");
  assert.equal(formatMessageTime("2026-12-13T09:05:30", now), "13/12 09:05");
  assert.equal(formatMessageTime(null, now), "");
});

test("messagePreview names the picture", () => {
  assert.equal(messagePreview({ content: "chào", hasImage: false }), "chào");
  assert.equal(messagePreview({ content: "", hasImage: true }), "[Hình ảnh]");
  assert.equal(messagePreview({ content: "vé của tôi", hasImage: true }), "[Hình ảnh] vé của tôi");
  assert.equal(messagePreview(null), "");
});

test("supportImageError accepts JPEG, PNG and WebP up to 5 MB", () => {
  const MB = 1024 * 1024;
  assert.equal(supportImageError({ type: "image/png", size: 5 * MB }), null);
  assert.match(supportImageError({ type: "image/png", size: 5 * MB + 1 }), /5MB/);
  assert.match(supportImageError({ type: "image/svg+xml", size: 10 }), /JPG/);
  assert.match(supportImageError({ type: "image/png", size: 0 }), /trống/);
});

test("customerName and badgeText", () => {
  assert.equal(customerName({ fullName: " ", username: "alice" }), "alice");
  assert.equal(customerName({ fullName: "Nguyễn An", username: "an" }), "Nguyễn An");
  assert.deepEqual([undefined, 0, 5, 100].map(badgeText), ["", "", "5", "99+"]);
});
