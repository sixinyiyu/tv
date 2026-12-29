import { expect, test } from "nsh/test";
import {
  findActiveLyricLine,
  findActiveLyricWord,
  nextMusicIndex,
  parseLyrics,
  parseWordSync,
  previousMusicIndex,
} from "./index";
import { lyricTitleCandidates, scoreLrclibRecord } from "./lrclib";

test("LRC timestamps, multiple tags and plain metadata parse into sorted lines", () => {
  const raw = [
    "[ti:晴天]",
    "[ar:周杰伦]",
    "[00:30.50][01:02.250]故事的小黄花",
    "[00:34.00]从出生那年就飘着",
  ].join("\n");
  const parsed = parseLyrics(raw);
  expect(parsed.synced).toBe(true);
  expect(parsed.lines.length).toBe(3);
  expect(parsed.lines[0].time).toBeCloseTo(30.5, 3);
  expect(parsed.lines[0].text).toBe("故事的小黄花");
  expect(parsed.lines[1].time).toBeCloseTo(34, 3);
  expect(parsed.lines[2].time).toBeCloseTo(62.25, 3);
});

test("LRC offset shifts timestamps and negative values clamp at zero", () => {
  const parsed = parseLyrics("[offset:500]\n[00:01.00]第一句\n[00:03.00]第二句");
  expect(parsed.lines[0].time).toBeCloseTo(0.5, 3);
  expect(parsed.lines[1].time).toBeCloseTo(2.5, 3);
  const early = parseLyrics("[offset:5000]\n[00:01.00]第一句");
  expect(early.lines[0].time).toBe(0);
});

test("enhanced LRC word tags produce per-word timings", () => {
  const parsed = parseLyrics("[00:10.00]<00:10.00>Hello <00:10.60>world <00:11.20>again");
  expect(parsed.lines.length).toBe(1);
  expect(parsed.lines[0].text).toBe("Hello world again");
  expect(parsed.lines[0].words?.map((word) => word.text)).toEqual(["Hello ", "world ", "again"]);
  expect(parsed.lines[0].words?.[1].time).toBeCloseTo(10.6, 3);
  expect(findActiveLyricWord(parsed.lines[0], 10.7)).toBe(1);
  expect(findActiveLyricWord(parsed.lines[0], 9)).toBe(-1);
});

test("translations merge by LRC timestamp or by plain line index", () => {
  const synced = parseLyrics(
    "[00:10.00]Hello\n[00:15.00]World",
    "[00:10.10]你好\n[00:15.05]世界",
  );
  expect(synced.lines.map((line) => line.translation)).toEqual(["你好", "世界"]);

  const plain = parseLyrics("[00:10.00]Hello\n[00:15.00]World", "你好\n世界");
  expect(plain.lines.map((line) => line.translation)).toEqual(["你好", "世界"]);
});

test("word-sync lyricsfile takes precedence over line-only LRC", () => {
  const wordSync = [
    "version: '1.0'",
    "lines:",
    "- text: 故事的小黄花",
    "  start_ms: 29250",
    "  end_ms: 32000",
    "  words:",
    "  - text: 故事的",
    "    start_ms: 29250",
    "  - text: 小黄花",
    "    start_ms: 30500",
  ].join("\n");
  const parsed = parseLyrics("[00:29.25]故事的小黄花", null, wordSync);
  expect(parsed.lines.length).toBe(1);
  expect(parsed.lines[0].time).toBeCloseTo(29.25, 3);
  expect(parsed.lines[0].words?.length).toBe(2);
  expect(parsed.lines[0].words?.[1].time).toBeCloseTo(30.5, 3);
  expect(parseWordSync(wordSync).lines[0].text).toBe("故事的小黄花");
});

test("plain lyrics become unsynced lines and active lookup finds the surrounding line", () => {
  const plain = parseLyrics("第一行\n\n第二行");
  expect(plain.synced).toBe(false);
  expect(plain.lines.map((line) => line.text)).toEqual(["第一行", "第二行"]);

  const lines = parseLyrics("[00:10.00]A\n[00:20.00]B\n[00:30.00]C").lines;
  expect(findActiveLyricLine(lines, 5)).toBe(-1);
  expect(findActiveLyricLine(lines, 10)).toBe(0);
  expect(findActiveLyricLine(lines, 25)).toBe(1);
  expect(findActiveLyricLine(lines, 100)).toBe(2);
});

test("decorated video titles yield LRCLIB song-title candidates", () => {
  const candidates = lyricTitleCandidates("【4K Hi-Res】晴天-周杰伦");
  expect(candidates).toContain("晴天");
  expect(candidates).toContain("周杰伦");
  expect(candidates).toContain("晴天-周杰伦");
  expect(lyricTitleCandidates("晴天")).toEqual(["晴天"]);
});

test("LRCLIB scoring accepts a song named in a decorated title but rejects unrelated videos", () => {
  const record = { trackName: "晴天", artistName: "周杰伦", duration: 270, syncedLyrics: "[00:01]x", hasWordSync: true };
  const decorated = scoreLrclibRecord(
    { id: "1", title: "【4K Hi-Res】晴天-周杰伦", artist: "如歌如梦", duration: 270 },
    record,
  );
  expect(decorated).toBeGreaterThanOrEqual(60);
  const exact = scoreLrclibRecord({ id: "2", title: "晴天", artist: "周杰伦", duration: 270 }, record);
  expect(exact).toBeGreaterThan(decorated);
  const unrelated = scoreLrclibRecord(
    { id: "3", title: "晴天-风力发电机修复", artist: "手工区UP", duration: 90 },
    record,
  );
  expect(unrelated).toBeLessThan(60);
});

test("queue mode picks sequential, repeat-one and shuffle indices", () => {
  expect(nextMusicIndex(1, 3, "sequential", false)).toBe(2);
  expect(nextMusicIndex(2, 3, "sequential", true)).toBe(null);
  expect(nextMusicIndex(1, 3, "repeat-one", true)).toBe(1);
  expect(nextMusicIndex(1, 3, "repeat-one", false)).toBe(2);
  expect(nextMusicIndex(0, 3, "shuffle", true, () => 0)).toBe(1);
  expect(nextMusicIndex(1, 3, "shuffle", true, () => 0)).toBe(0);
  expect(nextMusicIndex(1, 1, "shuffle", true)).toBe(null);
  expect(previousMusicIndex(0)).toBe(null);
  expect(previousMusicIndex(2)).toBe(1);
});
