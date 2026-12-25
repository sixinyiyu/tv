// The instance's `@field url` is given as config, exactly as a user fills it in when adding the
// live source. Offline: every request is answered from fixtures/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { plugin } from "ntv-plugin-sdk/harness";

const live = await plugin({
  offline: true,
  fixtures: "fixtures/index.json",
  config: { url: "https://live.example.com/tv.m3u" },
});

test("channels lists every channel and its streams", async () => {
  const playlist = await live.call("live.channels");
  assert.equal(playlist.channels.length, 2);
  assert.equal(playlist.channels[0].name, "CCTV-1");
  assert.equal(playlist.channels[0].streams[0].url, "http://media.example.com/cctv1.m3u8");
  assert.equal(playlist.channels[1].group, "卫视");
});

test("without the playlist address it says what to fill in", async () => {
  const r = await live.tryCall("live.channels", [], { config: {} });
  assert.equal(r.ok, false);
  assert.match(r.error, /live source address/i);
});
