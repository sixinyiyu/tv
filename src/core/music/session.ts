// The current music queue (in-memory): tracks from one music source search, shared by the music
// page and the audio player page.
import { signal } from "nsh";
import type { MusicItem } from "ntv-native";
import type { MusicPlaybackMode } from "./prefs";

/** One queued track with the source that can resolve its playback URL. */
export interface MusicPlayItem {
  sourceId: string;
  pluginId: string;
  sourceName: string;
  item: MusicItem;
}

export interface MusicSession {
  title: string;
  items: MusicPlayItem[];
  index: number;
}

const sessionStore = signal<MusicSession | null>(null);

/** The active music queue, or null (reactive). */
export const musicSession = (): MusicSession | null => sessionStore();

/** Starts playing `items` at `index`. */
export function startMusicPlayback(title: string, items: MusicPlayItem[], index = 0): void {
  if (items.length === 0) return;
  sessionStore.set({ title, items, index: Math.min(Math.max(0, index), items.length - 1) });
}

/** Switches to another item in the queue. */
export function selectMusicIndex(index: number): void {
  sessionStore.update((current) => {
    if (!current || index < 0 || index >= current.items.length) return current;
    return { ...current, index };
  });
}

/** Stops playback and drops the queue. */
export function clearMusicPlayback(): void {
  if (sessionStore() !== null) sessionStore.set(null);
}

/**
 * Picks the next queue index. Manual "next" always advances sequentially unless shuffle is on;
 * automatic advance (a track ended) honours repeat-one. Returns null when the queue ends.
 */
export function nextMusicIndex(
  index: number,
  total: number,
  mode: MusicPlaybackMode,
  auto = false,
  random: () => number = Math.random,
): number | null {
  if (total <= 0 || index < 0 || index >= total) return null;
  if (mode === "repeat-one" && auto) return index;
  if (mode === "shuffle" && total > 1) {
    const value = random();
    const normalized = Number.isFinite(value) ? Math.min(0.999999, Math.max(0, value)) : 0;
    const pick = Math.floor(normalized * (total - 1));
    return pick >= index ? pick + 1 : pick;
  }
  return index + 1 < total ? index + 1 : null;
}

/** Picks the previous queue index, or null at the start of the queue. */
export function previousMusicIndex(index: number): number | null {
  return index > 0 ? index - 1 : null;
}
