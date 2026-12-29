// The current playback queue (in-memory): episodes of one line from a playback source, started from the
// episodes page and shared by the player page and the playlist page.
import { signal } from "nsh";
import type { Media, Subtitle } from "ntv-native";
import type { MatchHints } from "../sources/match";

/** One queued episode. */
export interface PlayItem {
  sourceId: string;
  pluginId: string;
  sourceName: string;
  lineName: string;
  episodeName: string;
  episodeUrl: string;
  /** Whether the URL must be resolved by `source.resolve()` before playback. */
  resolve: boolean;
  key?: string | null;
  connections: number;
  subtitles: Subtitle[];
  headers?: Record<string, string>;
  /** Marks a live stream (disables seek/VOD controls). */
  live?: boolean;
}

/** Where to go when a history-replayed URL no longer plays and sources must be matched instead. */
export interface PlaybackFallback {
  pluginId: string;
  mediaId: string;
  title: string;
  hints?: MatchHints;
}

export interface PlaybackSession {
  title: string;
  mediaId: string;
  pluginId: string;
  media: Media;
  items: PlayItem[];
  index: number;
  /** Set only when replaying a saved watch-history URL; a play failure falls back to source matching. */
  fallback?: PlaybackFallback;
}

const sessionStore = signal<PlaybackSession | null>(null);

/** The active playback queue, or null (reactive). */
export const playbackSession = (): PlaybackSession | null => sessionStore();

/** Starts playback of `session`. */
export function startPlayback(session: PlaybackSession): void {
  sessionStore.set(session);
}

/** Switches to another item in the queue. */
export function selectPlaybackIndex(index: number): void {
  sessionStore.update((current) => {
    if (!current || index < 0 || index >= current.items.length) return current;
    return { ...current, index };
  });
}

/** Stops playback and drops the queue. */
export function clearPlayback(): void {
  if (sessionStore() !== null) sessionStore.set(null);
}
