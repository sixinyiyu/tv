// Playback source instances (MacCMS / WebDAV / remote source plugins): each has its own name and
// instance config (`@field`), persisted locally in `ntv.sources.v1`.
import { persisted } from "../store/persist";

export interface PlaybackSourceRecord {
  id: string;
  pluginId: string;
  name: string;
  config: Record<string, string>;
  addedAt: number;
}

export const SOURCES_STORAGE_KEY = "ntv.sources.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSources(raw: unknown): PlaybackSourceRecord[] | null {
  if (!Array.isArray(raw)) return null;
  const out: PlaybackSourceRecord[] = [];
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
      addedAt: typeof item.addedAt === "number" && Number.isFinite(item.addedAt) ? item.addedAt : 0,
    });
  }
  return out;
}

const store = persisted<PlaybackSourceRecord[]>(SOURCES_STORAGE_KEY, [], parseSources);

/** All playback sources (reactive). */
export function playbackSources(): PlaybackSourceRecord[] {
  return store.get();
}

/** Looks up a playback source by id. */
export function findPlaybackSource(id: string): PlaybackSourceRecord | null {
  return store.get().find((source) => source.id === id) ?? null;
}

/** Adds a playback source. */
export function addPlaybackSource(record: PlaybackSourceRecord): void {
  store.update((list) => [...list, record]);
}

/** Removes a playback source by id. */
export function removePlaybackSource(id: string): void {
  store.update((list) => list.filter((source) => source.id !== id));
}

/** Whether an identical instance (same plugin and config) already exists. */
export function hasDuplicateSource(pluginId: string, config: Record<string, string>): boolean {
  const key = JSON.stringify(config);
  return store.get().some((source) => source.pluginId === pluginId && JSON.stringify(source.config) === key);
}
