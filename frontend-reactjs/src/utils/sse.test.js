import { test } from "node:test";
import assert from "node:assert/strict";
import { createSseParser, reconnectDelay } from "./sse.js";

const parse = (chunks) => {
  const events = [];
  const parser = createSseParser((e) => events.push(e));
  for (const chunk of chunks) parser.feed(chunk);
  return events;
};

test("events are found wherever the network cuts the text", () => {
  const text = ': connected\n\nevent: message\ndata: {"a":"x: y"}\n\n: ping\n\nevent: read\ndata: {}\n\n';
  const expected = [
    { type: "message", data: '{"a":"x: y"}' },
    { type: "read", data: "{}" },
  ];
  assert.deepEqual(parse([text]), expected);
  assert.deepEqual(parse([...text]), expected); // one character at a time
});

test("an unfinished event is not delivered", () => {
  assert.deepEqual(parse(["event: message\ndata: {}\n"]), []);
});

test("CRLF, several data lines and the default type", () => {
  assert.deepEqual(parse(["data: a\r\ndata: b\r\n\r\n"]), [{ type: "message", data: "a\nb" }]);
});

test("reconnectDelay grows up to 30 seconds", () => {
  assert.deepEqual([0, 1, 2, 3, 20].map(reconnectDelay), [1000, 1000, 2000, 4000, 30000]);
});
