import { test } from "node:test";
import assert from "node:assert/strict";
import { getYouTubeId, youTubeEmbedUrl, youTubeThumbnailUrl } from "./youtube.js";

const ID = "dQw4w9WgXcQ";

test("extracts the id of the usual YouTube link shapes", () => {
  for (const url of [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=42s&list=PL123`,
    `http://m.youtube.com/watch?feature=share&v=${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/embed/${ID}?autoplay=1`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}`,
    `www.youtube.com/watch?v=${ID}`,
    `  youtu.be/${ID}  `,
    ID,
  ]) {
    assert.equal(getYouTubeId(url), ID, url);
  }
});

test("rejects anything else", () => {
  for (const url of [
    null,
    undefined,
    "",
    "   ",
    `https://example.com/watch?v=${ID}`,
    `https://youtube.com.evil.com/watch?v=${ID}`,
    `https://evilyoutube.com/watch?v=${ID}`,
    `javascript:alert(1)//youtu.be/${ID}`,
    "https://www.youtube.com/watch?v=short",
    `https://www.youtube.com/watch?v=${ID}"onload=x`,
    "https://www.youtube.com/channel/UC1234567890",
    `https://user:pass@www.youtube.com/watch?v=${ID}`,
    "not a url",
  ]) {
    assert.equal(getYouTubeId(url), null, String(url));
  }
});

test("embed and thumbnail URLs are built from the id only", () => {
  const embed = new URL(youTubeEmbedUrl(ID));
  assert.equal(embed.origin, "https://www.youtube-nocookie.com");
  assert.equal(embed.pathname, `/embed/${ID}`);
  assert.equal(embed.searchParams.get("autoplay"), "1");
  assert.equal(youTubeThumbnailUrl(ID), `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
});
