// Device-local music player preferences: online lyric fallback, playback quality and queue mode.
import { persisted } from "../store/persist";

export type MusicQuality = "low" | "standard" | "high" | "super";
export type MusicPlaybackMode = "sequential" | "repeat-one" | "shuffle";

export const MUSIC_QUALITIES: readonly MusicQuality[] = ["low", "standard", "high", "super"];
export const MUSIC_PLAYBACK_MODES: readonly MusicPlaybackMode[] = ["sequential", "repeat-one", "shuffle"];

export const MUSIC_ONLINE_LYRICS_STORAGE_KEY = "ntv.music-online-lyrics.v1";
export const MUSIC_QUALITY_STORAGE_KEY = "ntv.music-quality.v1";
export const MUSIC_PLAYBACK_MODE_STORAGE_KEY = "ntv.music-playback-mode.v1";

function parseBool(raw: unknown): boolean | null {
  return typeof raw === "boolean" ? raw : null;
}

function parseQuality(raw: unknown): MusicQuality | null {
  return typeof raw === "string" && (MUSIC_QUALITIES as readonly string[]).includes(raw) ? (raw as MusicQuality) : null;
}

function parseMode(raw: unknown): MusicPlaybackMode | null {
  return typeof raw === "string" && (MUSIC_PLAYBACK_MODES as readonly string[]).includes(raw)
    ? (raw as MusicPlaybackMode)
    : null;
}

const onlineLyricsStore = persisted<boolean>(MUSIC_ONLINE_LYRICS_STORAGE_KEY, true, parseBool);
const qualityStore = persisted<MusicQuality>(MUSIC_QUALITY_STORAGE_KEY, "standard", parseQuality);
const modeStore = persisted<MusicPlaybackMode>(MUSIC_PLAYBACK_MODE_STORAGE_KEY, "sequential", parseMode);

export function onlineLyricsPref(): boolean {
  return onlineLyricsStore.get();
}

export function setOnlineLyricsPref(value: boolean): void {
  if (onlineLyricsStore.get() !== value) onlineLyricsStore.set(value);
}

export function musicQualityPref(): MusicQuality {
  return qualityStore.get();
}

export function setMusicQualityPref(value: MusicQuality): void {
  if (qualityStore.get() !== value) qualityStore.set(value);
}

export function musicPlaybackModePref(): MusicPlaybackMode {
  return modeStore.get();
}

export function setMusicPlaybackModePref(value: MusicPlaybackMode): void {
  if (modeStore.get() !== value) modeStore.set(value);
}
