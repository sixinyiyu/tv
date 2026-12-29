// Watch history (持久化): one entry per media, updated by the player's progress events; feeds the
// home page's 继续观看 row and the history page.
import { persisted } from "../store/persist";
import type { PlayItem } from "./session";

export interface HistoryEntry {
  key: string;
  pluginId: string;
  mediaId: string;
  title: string;
  poster?: string | null;
  backdrop?: string | null;
  episodeName?: string;
  /** Seconds watched. */
  progress: number;
  /** Total duration in seconds (0 when unknown). */
  duration: number;
  updatedAt: number;
  /** Last played queue item, kept so "play" can retry the previous URL before matching sources. */
  playback?: PlayItem;
}

export const HISTORY_STORAGE_KEY = "ntv.history.v1";
const MAX_ENTRIES = 30;

function parsePlayback(raw: unknown): PlayItem | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const value = raw as Record<string, unknown>;
  if (typeof value.episodeUrl !== "string" || !value.episodeUrl.trim()) return undefined;
  if (typeof value.sourceId !== "string" || typeof value.pluginId !== "string") return undefined;
  const headers: Record<string, string> = {};
  if (typeof value.headers === "object" && value.headers !== null) {
    for (const [key, entry] of Object.entries(value.headers as Record<string, unknown>)) {
      if (typeof entry === "string") headers[key] = entry;
    }
  }
  const subtitleFormats = new Set(["auto", "srt", "ass", "ssa", "vtt", "sup", "sub", "idx", "smi", "ttml", "lrc"]);
  const subtitles = Array.isArray(value.subtitles)
    ? value.subtitles.filter((entry): entry is PlayItem["subtitles"][number] => {
        if (typeof entry !== "object" || entry === null) return false;
        const subtitle = entry as { url?: unknown; format?: unknown };
        return typeof subtitle.url === "string" && typeof subtitle.format === "string" && subtitleFormats.has(subtitle.format);
      })
    : [];
  return {
    sourceId: value.sourceId,
    pluginId: value.pluginId,
    sourceName: typeof value.sourceName === "string" ? value.sourceName : "",
    lineName: typeof value.lineName === "string" ? value.lineName : "",
    episodeName: typeof value.episodeName === "string" ? value.episodeName : "",
    episodeUrl: value.episodeUrl,
    resolve: value.resolve === true,
    key: typeof value.key === "string" ? value.key : null,
    connections:
      typeof value.connections === "number" && Number.isFinite(value.connections)
        ? Math.min(8, Math.max(1, Math.floor(value.connections)))
        : 1,
    subtitles,
    headers,
    live: value.live === true,
  };
}

function parseHistory(raw: unknown): HistoryEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const out: HistoryEntry[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const r = item as Record<string, unknown>;
    if (typeof r.key !== "string" || typeof r.title !== "string") continue;
    out.push({
      key: r.key,
      pluginId: typeof r.pluginId === "string" ? r.pluginId : "",
      mediaId: typeof r.mediaId === "string" ? r.mediaId : "",
      title: r.title,
      poster: typeof r.poster === "string" ? r.poster : null,
      backdrop: typeof r.backdrop === "string" ? r.backdrop : null,
      episodeName: typeof r.episodeName === "string" ? r.episodeName : undefined,
      progress: typeof r.progress === "number" && Number.isFinite(r.progress) ? r.progress : 0,
      duration: typeof r.duration === "number" && Number.isFinite(r.duration) ? r.duration : 0,
      updatedAt: typeof r.updatedAt === "number" && Number.isFinite(r.updatedAt) ? r.updatedAt : 0,
      playback: parsePlayback(r.playback),
    });
  }
  return out;
}

const store = persisted<HistoryEntry[]>(HISTORY_STORAGE_KEY, [], parseHistory);

/** All watch-history entries, most recent first (reactive). */
export function watchHistory(): HistoryEntry[] {
  return store.get();
}

/** Adds or updates a watch-history entry for `entry.key`. */
export function recordHistory(entry: Omit<HistoryEntry, "updatedAt"> & { updatedAt?: number }): void {
  store.update((list) => {
    const rest = list.filter((item) => item.key !== entry.key);
    return [{ ...entry, updatedAt: entry.updatedAt ?? Date.now() }, ...rest].slice(0, MAX_ENTRIES);
  });
}

/** Removes one entry. */
export function removeHistory(key: string): void {
  store.update((list) => list.filter((item) => item.key !== key));
}

/** Removes history entries created by a deleted catalog plugin (e.g. a TVBox virtual home source). */
export function removeHistoryByPlugin(pluginId: string): void {
  store.update((list) => {
    const next = list.filter((item) => item.pluginId !== pluginId);
    return next.length === list.length ? list : next;
  });
}

/** Clears all watch history. */
export function clearHistory(): void {
  if (store.get().length > 0) store.set([]);
}

/** The watch-history entry for a media key, or null. */
export function findHistory(key: string): HistoryEntry | null {
  return store.get().find((item) => item.key === key) ?? null;
}

/**
 * Where to resume the current episode: only the same episode's entry counts, and a nearly
 * finished or barely started entry starts from the beginning.
 */
export function resumePosition(entry: HistoryEntry | null, episodeName?: string): number {
  if (!entry) return 0;
  if (entry.episodeName && entry.episodeName !== episodeName) return 0;
  if (!Number.isFinite(entry.progress) || entry.progress <= 5) return 0;
  if (entry.duration > 0 && (entry.progress >= entry.duration - 5 || entry.progress / entry.duration >= 0.95)) return 0;
  return entry.progress;
}
