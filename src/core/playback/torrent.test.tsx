import { expect, test } from "nsh/test";
import { isMagnetUrl } from "./torrent";

test("magnet playback URLs are detected case-insensitively", () => {
  expect(isMagnetUrl("magnet:?xt=urn:btih:8383D6547076BB2AEB9BEABD19C65395FD4D7189")).toBe(true);
  expect(isMagnetUrl("  MAGNET:?xt=urn:btih:8383D6547076BB2AEB9BEABD19C65395FD4D7189  ")).toBe(true);
  expect(isMagnetUrl("https://example.com/video.m3u8")).toBe(false);
  expect(isMagnetUrl("magnet:?dn=missing-hash")).toBe(true);
});
