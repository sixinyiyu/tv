// The last successful `Catalog.home()` result per catalog plugin, shown while the next load runs or when a
// request fails (the UI falls back to it before showing an error state). Device-local, not synced.
import type { Section } from "ntv-native";
import { persisted } from "../store/persist";

export interface HomeCacheEntry {
  sections: Section[];
  savedAt: number;
}

export type HomeCacheMap = Record<string, HomeCacheEntry>;

export const HOME_CACHE_STORAGE_KEY = "ntv.home-cache.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSection(raw: unknown): Section | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== "string" || typeof raw.title !== "string" || typeof raw.layout !== "string") return null;
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
  return {
    id: raw.id,
    title: raw.title,
    subtitle: typeof raw.subtitle === "string" ? raw.subtitle : null,
    layout: raw.layout as Section["layout"],
    builtin: typeof raw.builtin === "string" ? (raw.builtin as Section["builtin"]) : null,
    list: typeof raw.list === "string" ? raw.list : null,
    ranked: raw.ranked === true,
    columns: typeof raw.columns === "number" ? raw.columns : null,
    text: typeof raw.text === "string" ? raw.text : null,
    media: list(raw.media) as Section["media"],
    live: list(raw.live) as Section["live"],
    tiles: list(raw.tiles) as Section["tiles"],
    people: list(raw.people) as Section["people"],
    images: list(raw.images) as string[],
    facts: list(raw.facts) as Section["facts"],
  };
}

function parseCache(raw: unknown): HomeCacheMap | null {
  if (!isRecord(raw)) return null;
  const out: HomeCacheMap = {};
  for (const [pluginId, entry] of Object.entries(raw)) {
    if (!isRecord(entry) || !Array.isArray(entry.sections)) continue;
    const sections: Section[] = [];
    for (const item of entry.sections) {
      const parsed = parseSection(item);
      if (parsed) sections.push(parsed);
    }
    if (sections.length === 0) continue;
    out[pluginId] = {
      sections,
      savedAt: typeof entry.savedAt === "number" && Number.isFinite(entry.savedAt) ? entry.savedAt : 0,
    };
  }
  return out;
}

const store = persisted<HomeCacheMap>(HOME_CACHE_STORAGE_KEY, {}, parseCache);

/** The cached home sections for `pluginId`, or null when none were saved yet. */
export function cachedHomeSections(pluginId: string): Section[] | null {
  const entry = store.get()[pluginId];
  return entry && entry.sections.length > 0 ? entry.sections : null;
}

/** Remembers a successful `Catalog.home()` result for `pluginId`. */
export function saveHomeCache(pluginId: string, sections: readonly Section[]): void {
  if (sections.length === 0) return;
  store.update((current) => ({ ...current, [pluginId]: { sections: [...sections], savedAt: Date.now() } }));
}

/** Removes every cached home layout for one plugin (all configs/languages; e.g. after deleting its TVBox source). */
export function removeHomeCache(pluginId: string): void {
  store.update((current) => {
    const prefix = `${pluginId}|`;
    const keys = Object.keys(current).filter((key) => key === pluginId || key.startsWith(prefix));
    if (keys.length === 0) return current;
    const next = { ...current };
    for (const key of keys) delete next[key];
    return next;
  });
}

/** Clears the cache (for tests or a user reset). */
export function clearHomeCache(): void {
  if (Object.keys(store.get()).length > 0) store.set({});
}
