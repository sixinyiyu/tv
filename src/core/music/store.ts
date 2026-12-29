// Music source instances (music plugins with their own name and instance config), persisted
// locally in `ntv.music-sources.v1`.
import { persisted } from "../store/persist";

export interface MusicSourceRecord {
  id: string;
  pluginId: string;
  name: string;
  config: Record<string, string>;
  addedAt: number;
}

export const MUSIC_SOURCES_STORAGE_KEY = "ntv.music-sources.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseMusicSources(raw: unknown): MusicSourceRecord[] | null {
  if (!Array.isArray(raw)) return null;
  const out: MusicSourceRecord[] = [];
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

const store = persisted<MusicSourceRecord[]>(MUSIC_SOURCES_STORAGE_KEY, [], parseMusicSources);

/** All configured music sources (reactive). */
export function musicSources(): MusicSourceRecord[] {
  return store.get();
}

/** Looks up a music source by id. */
export function findMusicSource(id: string): MusicSourceRecord | null {
  return store.get().find((source) => source.id === id) ?? null;
}

/** Adds a music source. */
export function addMusicSource(record: MusicSourceRecord): void {
  store.update((list) => [...list, record]);
}

/** Removes a music source by id. */
export function removeMusicSource(id: string): void {
  store.update((list) => list.filter((source) => source.id !== id));
}

/** Renames a music source. */
export function renameMusicSource(id: string, name: string): void {
  const trimmed = name.trim();
  if (!trimmed) return;
  store.update((list) => list.map((source) => (source.id === id ? { ...source, name: trimmed } : source)));
}

/** Whether an identical music instance (same plugin and config) already exists. */
export function hasDuplicateMusicSource(pluginId: string, config: Record<string, string>): boolean {
  const key = JSON.stringify(config);
  return store.get().some((source) => source.pluginId === pluginId && JSON.stringify(source.config) === key);
}
