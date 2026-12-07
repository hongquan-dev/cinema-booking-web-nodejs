import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeLinkUrl, parseAllowedHosts, createChatUrlTransform } from "./safeUrl.js";

test("http and https links are kept (normalized)", () => {
  assert.equal(sanitizeLinkUrl("https://example.com/phim?id=1"), "https://example.com/phim?id=1");
  assert.equal(sanitizeLinkUrl("http://example.com"), "http://example.com/");
  assert.equal(sanitizeLinkUrl("  HTTPS://Example.com/a  "), "https://example.com/a");
});

test("dangerous schemes are dropped", () => {
  for (const url of [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "java\tscript:alert(1)",
    "data:text/html;base64,PHNjcmlwdD4=",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "ftp://example.com/x",
    "mailto:a@b.c",
  ]) {
    assert.equal(sanitizeLinkUrl(url), null, url);
  }
});

test("relative, protocol-relative, credentials and junk are dropped", () => {
  for (const url of ["/admin", "../x", "//evil.com/x", "evil.com", "#top", "", "https://user:pw@example.com", "https://", null, 42]) {
    assert.equal(sanitizeLinkUrl(url), null, String(url));
  }
  assert.equal(sanitizeLinkUrl(`https://example.com/${"a".repeat(3000)}`), null);
});

test("host whitelist: exact host and subdomains only", () => {
  const hosts = parseAllowedHosts(" Example.com, .cinema.vn ,, ");
  assert.deepEqual(hosts, ["example.com", "cinema.vn"]);
  assert.equal(sanitizeLinkUrl("https://example.com/a", hosts), "https://example.com/a");
  assert.equal(sanitizeLinkUrl("https://www.cinema.vn/", hosts), "https://www.cinema.vn/");
  assert.equal(sanitizeLinkUrl("https://evilexample.com/", hosts), null);
  assert.equal(sanitizeLinkUrl("https://example.com.evil.io/", hosts), null);
  assert.deepEqual(parseAllowedHosts(undefined), []);
  assert.deepEqual(parseAllowedHosts(""), []);
});

test("urlTransform filters href and removes every other URL attribute", () => {
  const transform = createChatUrlTransform([]);
  assert.equal(transform("https://example.com/", "href"), "https://example.com/");
  assert.equal(transform("javascript:alert(1)", "href"), null);
  assert.equal(transform("https://example.com/a.png", "src"), null);
});
