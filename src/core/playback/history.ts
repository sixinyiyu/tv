// Watch history (持久化): one entry per media, updated by the player's progress events; feeds the
// home page's 继续观看 row and the history page.
import { persisted } from "../store/persist";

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
}

export const HISTORY_STORAGE_KEY = "ntv.history.v1";
const MAX_ENTRIES = 30;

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

/** Clears all watch history. */
export function clearHistory(): void {
  if (store.get().length > 0) store.set([]);
}
