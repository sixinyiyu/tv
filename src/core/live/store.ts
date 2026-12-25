// Live TV sources (M3U/M3U8 playlists and IPTV txt lists): each has its own name and live plugin
// instance config (`@field`, usually just `url`), persisted locally in `ntv.live-sources.v1`.
import { persisted } from "../store/persist";

export interface LiveSourceRecord {
  id: string;
  pluginId: string;
  name: string;
  config: Record<string, string>;
  addedAt: number;
}

export const LIVE_SOURCES_STORAGE_KEY = "ntv.live-sources.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseLiveSources(raw: unknown): LiveSourceRecord[] | null {
  if (!Array.isArray(raw)) return null;
  const out: LiveSourceRecord[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string" || typeof item.pluginId !== "string") continue;
    const config: Record<string, string> = {};
    if (isRecord(item.config)) {
      for (const [key, value] of Object.entries(item.config)) {
        if (typeof value === "string") config[key] = value;
      }
    }
    out.push({
      id: item.id,
      pluginId: item.pluginId,
      name: typeof item.name === "string" && item.name ? item.name : item.pluginId,
      config,
      addedAt: typeof item.addedAt === "number" && Number.isFinite(item.addedAt) && item.addedAt >= 0 ? item.addedAt : 0,
    });
  }
  return out;
}

const store = persisted<LiveSourceRecord[]>(LIVE_SOURCES_STORAGE_KEY, [], parseLiveSources);

/** All configured live sources (reactive). */
export function liveSources(): LiveSourceRecord[] {
  return store.get();
}

/** Looks up a live source by id. */
export function findLiveSource(id: string): LiveSourceRecord | null {
  return store.get().find((source) => source.id === id) ?? null;
}

/** Adds a live source. */
export function addLiveSource(record: LiveSourceRecord): void {
  store.update((list) => [...list, record]);
}

/** Removes a live source by id. */
export function removeLiveSource(id: string): void {
  store.update((list) => list.filter((source) => source.id !== id));
}

/** Renames a live source. */
export function renameLiveSource(id: string, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  store.update((list) => list.map((source) => (source.id === id ? { ...source, name: trimmed } : source)));
}

/** Whether an identical live instance (same plugin and config) already exists. */
export function hasDuplicateLiveSource(pluginId: string, config: Record<string, string>): boolean {
  const key = JSON.stringify(config);
  return store.get().some((source) => source.pluginId === pluginId && JSON.stringify(source.config) === key);
}
