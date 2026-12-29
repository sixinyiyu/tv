// Music sources as the UI sees them: configured instances, plugin calls for each music action
// (`search`, `getMediaSource`, albums, artists, top lists, lyrics), and cross-source matching.
import {
  Music,
  type MusicItem,
  type MusicLyric,
  type MusicPage,
  type MusicTopListGroup,
  type Resolved,
} from "ntv-native";
import { createMusicRef, listPlugins, type PluginInfo } from "../plugins";
import { findMusicSource, musicSources, type MusicSourceRecord } from "./store";
import { fetchLrclibLyrics } from "./lrclib";
import { parseLyrics } from "./lyrics";

export {
  MUSIC_SOURCES_STORAGE_KEY,
  addMusicSource,
  findMusicSource,
  hasDuplicateMusicSource,
  musicSources,
  removeMusicSource,
  renameMusicSource,
  type MusicSourceRecord,
} from "./store";
export {
  MUSIC_ONLINE_LYRICS_STORAGE_KEY,
  MUSIC_PLAYBACK_MODES,
  MUSIC_QUALITIES,
  musicPlaybackModePref,
  musicQualityPref,
  onlineLyricsPref,
  setMusicPlaybackModePref,
  setMusicQualityPref,
  setOnlineLyricsPref,
  type MusicPlaybackMode,
  type MusicQuality,
} from "./prefs";
export {
  findActiveLyricLine,
  findActiveLyricWord,
  parseLyrics,
  parseWordSync,
  type LyricLine,
  type LyricWord,
  type ParsedLyrics,
} from "./lyrics";
export { fetchLrclibLyrics, type OnlineLyrics } from "./lrclib";
export {
  nextMusicIndex,
  previousMusicIndex,
  type MusicPlayItem,
  type MusicSession,
} from "./session";

/** Music plugins available for adding a source (localized to `language`). */
export function musicPlugins(language: string): PluginInfo[] {
  return listPlugins(language).filter((plugin) => plugin.provides.includes("music"));
}

/** The plugin providing a configured music source. */
export function musicPluginOf(source: MusicSourceRecord, language: string): PluginInfo | null {
  return listPlugins(language).find((plugin) => plugin.id === source.pluginId) ?? null;
}

/** Calls `music.search()` on a music source instance. */
export function searchMusicSource(
  plugin: PluginInfo,
  config: Record<string, string>,
  keyword: string,
  page: number,
  kind = "music",
  signal?: AbortSignal,
): Promise<MusicPage> {
  return Music.search(createMusicRef(plugin, config, signal), keyword, page, kind);
}

/** Calls `music.getMediaSource()` on a music source instance. */
export function musicMediaSource(
  plugin: PluginInfo,
  config: Record<string, string>,
  item: MusicItem,
  quality = "standard",
  signal?: AbortSignal,
): Promise<Resolved> {
  return Music.getMediaSource(createMusicRef(plugin, config, signal), item, quality);
}

/** Calls `music.validate()` on a music source instance. */
export function validateMusicSource(
  plugin: PluginInfo,
  config: Record<string, string>,
  signal?: AbortSignal,
): Promise<Record<string, string> | null> {
  return Music.validate(createMusicRef(plugin, config, signal));
}

/** Calls `music.getAlbumInfo()`. */
export function musicAlbumInfo(
  plugin: PluginInfo,
  config: Record<string, string>,
  item: MusicItem,
  signal?: AbortSignal,
): Promise<MusicPage> {
  return Music.getAlbumInfo(createMusicRef(plugin, config, signal), item);
}

/** Calls `music.getArtistWorks()`. */
export function musicArtistWorks(
  plugin: PluginInfo,
  config: Record<string, string>,
  item: MusicItem,
  page = 1,
  signal?: AbortSignal,
): Promise<MusicPage> {
  return Music.getArtistWorks(createMusicRef(plugin, config, signal), item, page);
}

/** Calls `music.getTopLists()`. */
export function musicTopLists(
  plugin: PluginInfo,
  config: Record<string, string>,
  signal?: AbortSignal,
): Promise<MusicTopListGroup[]> {
  return Music.getTopLists(createMusicRef(plugin, config, signal));
}

/** Calls `music.getTopListDetail()`. */
export function musicTopListDetail(
  plugin: PluginInfo,
  config: Record<string, string>,
  item: MusicItem,
  signal?: AbortSignal,
): Promise<MusicPage> {
  return Music.getTopListDetail(createMusicRef(plugin, config, signal), item);
}

/** Calls `music.getLyric()`, returning null when the source has no lyrics. */
export function musicLyric(
  plugin: PluginInfo,
  config: Record<string, string>,
  item: MusicItem,
  signal?: AbortSignal,
): Promise<MusicLyric | null> {
  return Music.getLyric(createMusicRef(plugin, config, signal), item);
}

/** Lyrics resolved for a track, including where they came from. */
export interface ResolvedLyrics {
  rawLrc?: string | null;
  translation?: string | null;
  wordSync?: string | null;
  origin: "plugin" | "lrclib";
}

/**
 * Loads lyrics for a track: the plugin's `getLyric` first, then optionally LRCLIB when the plugin
 * has no text. Network/plugin failures degrade to null so playback never depends on lyrics.
 */
export async function resolveMusicLyrics(
  plugin: PluginInfo,
  config: Record<string, string>,
  item: MusicItem,
  onlineFallback: boolean,
  signal?: AbortSignal,
): Promise<ResolvedLyrics | null> {
  try {
    const own = await musicLyric(plugin, config, item, signal);
    if (own && (own.rawLrc?.trim() || own.translation?.trim())) {
      const parsed = parseLyrics(own.rawLrc, own.translation);
      if (parsed.lines.length > 0) {
        return { rawLrc: own.rawLrc, translation: own.translation, origin: "plugin" };
      }
    }
  } catch {
    // Missing plugin exports or a failed lyrics request fall through to the online fallback.
  }
  if (!onlineFallback || signal?.aborted) return null;
  const online = await fetchLrclibLyrics(item, signal).catch(() => null);
  return online ?? null;
}

/** What a track is matched against across music sources. */
export interface MusicMatchTarget {
  title: string;
  artist?: string | null;
  album?: string | null;
  duration?: number | null;
}

/** One music source's best matching track. */
export interface MusicMatchCandidate {
  sourceId: string;
  sourceName: string;
  pluginId: string;
  item: MusicItem;
  score: number;
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/[\s\-_.,，。!！?？'"“”‘’()（）[\]【】《》<>]/g, "")
    .trim();
}

function titleScore(target: string, candidate: string): number {
  if (!target || !candidate) return 0;
  if (target === candidate) return 100;
  if (candidate.includes(target) || target.includes(candidate)) {
    const ratio = Math.min(target.length, candidate.length) / Math.max(target.length, candidate.length);
    return 70 + Math.round(ratio * 20);
  }
  // A loose character-bigram overlap catches minor decorations (live, cover, remix versions).
  const grams = (text: string) => {
    const out = new Set<string>();
    for (let i = 0; i + 1 < text.length; i += 1) out.add(text.slice(i, i + 2));
    return out;
  };
  const a = grams(target);
  const b = grams(candidate);
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const gram of a) if (b.has(gram)) shared += 1;
  const overlap = shared / Math.max(a.size, b.size);
  return overlap >= 0.5 ? Math.round(overlap * 70) : 0;
}

function artistScore(target: string | null | undefined, candidate: string | null | undefined): number {
  const a = normalizeText(target);
  const b = normalizeText(candidate);
  if (!a || !b) return 0;
  if (a === b) return 30;
  if (a.includes(b) || b.includes(a)) return 20;
  return -20;
}

function durationScore(target: number | null | undefined, candidate: number | null | undefined): number {
  if (!target || !candidate || target <= 0 || candidate <= 0) return 0;
  const delta = Math.abs(target - candidate);
  if (delta <= 5) return 15;
  if (delta <= 20) return 5;
  if (delta > 60) return -15;
  return 0;
}

/** Scores a candidate track against a target: title dominates, then artist, album and duration. */
export function scoreMusicCandidate(target: MusicMatchTarget, item: MusicItem): number {
  const title = titleScore(normalizeText(target.title), normalizeText(item.title));
  if (title < 50) return 0;
  const albumA = normalizeText(target.album);
  const albumB = normalizeText(item.album);
  let albumBonus = 0;
  if (albumA && albumB) albumBonus = albumA === albumB ? 10 : albumA.includes(albumB) || albumB.includes(albumA) ? 5 : 0;
  return title + artistScore(target.artist, item.artist) + albumBonus + durationScore(target.duration, item.duration);
}

function searchWithTimeout(
  plugin: PluginInfo,
  config: Record<string, string>,
  keyword: string,
  signal?: AbortSignal,
): Promise<MusicPage> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  return searchMusicSource(plugin, config, keyword, 1, "music", controller.signal).finally(() => {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  });
}

/**
 * Searches every configured music source for `target` and returns each source's best accepted
 * candidate. Sources that fail, time out or return unrelated tracks are omitted.
 */
export async function matchMusicSources(
  target: MusicMatchTarget,
  language: string,
  signal?: AbortSignal,
  sources: MusicSourceRecord[] = musicSources(),
): Promise<MusicMatchCandidate[]> {
  const keyword = target.title.trim();
  if (!keyword || sources.length === 0) return [];
  const plugins = listPlugins(language);
  const tasks = sources.map(async (source) => {
    const plugin = plugins.find((entry) => entry.id === source.pluginId);
    if (!plugin) return null;
    try {
      const page = await searchWithTimeout(plugin, source.config, keyword, signal);
      let best: { item: MusicItem; score: number } | null = null;
      for (const item of page.items ?? []) {
        const score = scoreMusicCandidate(target, item);
        if (score > 0 && (!best || score > best.score)) best = { item, score };
      }
      if (!best || best.score < 60) return null;
      return {
        sourceId: source.id,
        sourceName: source.name,
        pluginId: source.pluginId,
        item: best.item,
        score: best.score,
      };
    } catch {
      return null;
    }
  });
  const results = await Promise.all(tasks);
  return results.filter((value): value is MusicMatchCandidate => value !== null).sort((a, b) => b.score - a.score);
}
