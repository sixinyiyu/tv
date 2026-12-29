import { expect, test } from "nsh/test";
import type { MusicItem } from "ntv-native";
import { scoreMusicCandidate } from "./index";

function item(title: string, artist?: string, album?: string, duration?: number): MusicItem {
  return { id: title, title, artist, album, duration };
}

test("music matching prefers the same title and artist", () => {
  const target = { title: "晴天", artist: "周杰伦", album: "叶惠美", duration: 269 };
  const exact = scoreMusicCandidate(target, item("晴天", "周杰伦", "叶惠美", 270));
  const wrongArtist = scoreMusicCandidate(target, item("晴天", "翻唱歌手", undefined, 270));
  expect(exact).toBeGreaterThan(wrongArtist);
  expect(wrongArtist).toBeGreaterThan(0);
});

test("unrelated music titles are rejected", () => {
  const target = { title: "晴天", artist: "周杰伦" };
  expect(scoreMusicCandidate(target, item("夜曲", "周杰伦"))).toBe(0);
  expect(scoreMusicCandidate(target, item("晴天-周杰伦 live", "周杰伦"))).toBeGreaterThan(0);
});

test("duration outliers lose points", () => {
  const target = { title: "晴天", artist: "周杰伦", duration: 269 };
  const close = scoreMusicCandidate(target, item("晴天", "周杰伦", undefined, 270));
  const far = scoreMusicCandidate(target, item("晴天", "周杰伦", undefined, 600));
  expect(close).toBeGreaterThan(far);
});
