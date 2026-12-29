// Unit tests for restoring a saved playback position and looking up history entries.
import { expect, test } from "nsh/test";
import { findHistory, recordHistory, resumePosition, type HistoryEntry } from "./history";

const entry = (patch: Partial<HistoryEntry> = {}): HistoryEntry => ({
  key: "plugin:media",
  pluginId: "plugin",
  mediaId: "media",
  title: "示例",
  progress: 120,
  duration: 1000,
  updatedAt: 1,
  ...patch,
});

test("resumePosition resumes the same episode from a reasonable progress", () => {
  expect(resumePosition(entry({ episodeName: "第1集" }), "第1集")).toBe(120);
  expect(resumePosition(entry({ episodeName: "第1集" }), "第2集")).toBe(0);
  expect(resumePosition(entry({ progress: 3 }), undefined)).toBe(0);
});

test("resumePosition starts over for nearly finished or unknown entries", () => {
  expect(resumePosition(null, "第1集")).toBe(0);
  expect(resumePosition(entry({ progress: 990, duration: 1000 }), undefined)).toBe(0);
  expect(resumePosition(entry({ progress: 960, duration: 1000 }), undefined)).toBe(0);
  expect(resumePosition(entry({ progress: 120, duration: 0 }), undefined)).toBe(120);
});

test("recordHistory can be found back by media key", () => {
  const key = `test-history-${Date.now()}`;
  recordHistory({
    key,
    pluginId: "p",
    mediaId: "m",
    title: "测试影片",
    episodeName: "第3集",
    progress: 42,
    duration: 100,
  });
  const found = findHistory(key);
  expect(found?.progress).toBe(42);
  expect(found?.episodeName).toBe("第3集");
  expect(findHistory("missing-key")).toBe(null);
});

test("recordHistory keeps the last playback item for replay", () => {
  const key = `test-history-replay-${Date.now()}`;
  recordHistory({
    key,
    pluginId: "p",
    mediaId: "m",
    title: "测试影片",
    progress: 42,
    duration: 100,
    playback: {
      sourceId: "p:direct",
      pluginId: "p",
      sourceName: "线路1",
      lineName: "线路1",
      episodeName: "正片",
      episodeUrl: "https://example.com/movie.m3u8",
      resolve: false,
      key: null,
      connections: 1,
      subtitles: [],
      headers: {},
      live: false,
    },
  });
  expect(findHistory(key)?.playback?.episodeUrl).toBe("https://example.com/movie.m3u8");
});
