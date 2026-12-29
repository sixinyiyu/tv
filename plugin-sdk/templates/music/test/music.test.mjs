// The instance's `@field api` is given as config, exactly as a user fills it in when adding the
// music source. Offline: every request is answered from fixtures/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { plugin } from "ntv-plugin-sdk/harness";

const source = await plugin({
  offline: true,
  fixtures: "fixtures/index.json",
  config: { api: "https://music.example.com/api/" },
});

test("search finds the track and keeps its playback data in extra", async () => {
  const page = await source.call("music.search", ["Night", 1]);
  assert.equal(page.items[0].title, "Night Drive");
  assert.equal(page.items[0].artist, "Demo Artist");
  assert.equal(page.items[0].extra.streamUrl, "https://media.example.com/night-drive.mp3");
  assert.equal(page.hasMore, false);
});

test("getMediaSource resolves a track to a playable URL", async () => {
  const page = await source.call("music.search", ["Night", 1]);
  const resolved = await source.call("music.getMediaSource", [page.items[0], "high"]);
  assert.equal(resolved.url, "https://media.example.com/night-drive.mp3");
});

test("getLyric returns the track's lyrics", async () => {
  const page = await source.call("music.search", ["Night", 1]);
  const lyric = await source.call("music.getLyric", [page.items[0]]);
  assert.match(lyric.rawLrc, /Night Drive/);
});

test("without the API address it says what to fill in", async () => {
  const r = await source.tryCall("music.search", ["Night", 1], { config: {} });
  assert.equal(r.ok, false);
  assert.match(r.error, /API address/);
});
