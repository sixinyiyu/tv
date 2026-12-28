// Live TV sources as the UI sees them: the configured source list, the live plugins that can
// provide a source (`live` extension point), fetching a source's channel playlist, and the live
// page's current source/channel/line selection (kept in memory while the app runs).
import { signal } from "nsh";
import { Lives, type LivePlaylist } from "ntv-native";
import { createLiveRef, listPlugins, type PluginInfo } from "../plugins";
import { findTvBoxTopic, type TvBoxTopicRecord } from "../sources/tvbox-topic";
import { findLiveSource, liveSources, type LiveSourceRecord } from "./store";

export {
  LIVE_SOURCES_STORAGE_KEY,
  addLiveSource,
  findLiveSource,
  hasDuplicateLiveSource,
  liveSources,
  removeLiveSource,
  renameLiveSource,
  type LiveSourceRecord,
} from "./store";

/** Live plugins available for adding a source (localized to `language`). */
export function livePlugins(language: string): PluginInfo[] {
  return listPlugins(language).filter((plugin) => plugin.provides.includes("live"));
}

/** The plugin providing a configured live source. */
export function livePluginOf(source: LiveSourceRecord, language: string): PluginInfo | null {
  return listPlugins(language).find((plugin) => plugin.id === source.pluginId) ?? null;
}

const PLAYLIST_CACHE_TTL_MS = 10 * 60 * 1000;
const playlistCache = new Map<string, { playlist: LivePlaylist; at: number }>();
const playlistInflight = new Map<string, Promise<LivePlaylist>>();

function playlistCacheKey(plugin: PluginInfo, config: Record<string, string>): string {
  const entries = Object.entries(config).sort(([a], [b]) => a.localeCompare(b));
  return `${plugin.id}:${JSON.stringify(entries)}`;
}

/** Drops cached playlists (used when the live source list is reset). */
export function clearLivePlaylistCache(): void {
  playlistCache.clear();
  playlistInflight.clear();
}

export interface FetchLivePlaylistOptions {
  /** Bypass the cache and ask the plugin for a fresh playlist (the refresh button). */
  force?: boolean;
  /** Fall back to the last cached playlist when a refresh fails (default true). */
  allowStale?: boolean;
}

/**
 * Fetches and parses a live source's playlist through its plugin (`live.channels()`), caching the
 * last successful result so opening the live page right after previewing a source does not make a
 * second slow network request. A failed refresh falls back to the last cached playlist.
 */
export async function fetchLivePlaylist(
  plugin: PluginInfo,
  config: Record<string, string>,
  signal?: AbortSignal,
  options: FetchLivePlaylistOptions = {},
): Promise<LivePlaylist> {
  const key = playlistCacheKey(plugin, config);
  const cached = playlistCache.get(key);
  const fresh = cached && Date.now() - cached.at < PLAYLIST_CACHE_TTL_MS;
  if (!options.force && fresh) return cached.playlist;
  if (!options.force) {
    const existing = playlistInflight.get(key);
    if (existing) return existing;
  }
  let request: Promise<LivePlaylist>;
  request = Lives.channels(createLiveRef(plugin, config, signal))
    .then((playlist) => {
      playlistCache.set(key, { playlist, at: Date.now() });
      return playlist;
    })
    .catch((error) => {
      if (cached && !signal?.aborted && options.allowStale !== false) return cached.playlist;
      throw error;
    })
    .finally(() => {
      if (playlistInflight.get(key) === request) playlistInflight.delete(key);
    });
  playlistInflight.set(key, request);
  return request;
}

/** Converts a TVBox topic's persisted live entries into scoped live sources. */
export function tvboxTopicLiveSources(topic: TvBoxTopicRecord): LiveSourceRecord[] {
  return topic.lives.map((live) => ({
    id: live.id,
    pluginId: "live_m3u",
    name: live.name,
    config: { url: live.url },
    addedAt: topic.importedAt,
  }));
}

/** Live sources for a TVBox topic; empty when the topic no longer exists. */
export function tvboxLiveSources(topicId: string): LiveSourceRecord[] {
  const topic = findTvBoxTopic(topicId);
  return topic ? tvboxTopicLiveSources(topic) : [];
}

/** Fetches the playlist of a configured live source; fails when its plugin is gone. */
export function fetchLiveSourcePlaylist(
  source: LiveSourceRecord,
  language: string,
  signal?: AbortSignal,
  options: FetchLivePlaylistOptions = {},
) {
  const plugin = livePluginOf(source, language);
  if (!plugin) return Promise.reject(new Error(`live plugin not found: ${source.pluginId}`));
  return fetchLivePlaylist(plugin, source.config, signal, options);
}

/** A stable key for one channel inside its source. */
export function liveChannelKey(channel: { name: string; group?: string | null }): string {
  return `${channel.group ?? ""}\u0000${channel.name}`;
}

export interface LiveSelection {
  sourceId: string | null;
  group: string;
  channel: string;
  line: number;
}

const selection = signal<LiveSelection>({ sourceId: null, group: "", channel: "", line: 0 });

/** The live page's remembered source/group/channel/line. */
export function liveSelection(): LiveSelection {
  return selection();
}

/** Updates the remembered live selection. */
export function setLiveSelection(patch: Partial<LiveSelection>): void {
  selection.update((current) => ({ ...current, ...patch }));
}

/** Drops a deleted source from the remembered selection. */
export function forgetLiveSource(id: string): void {
  if (selection().sourceId === id) selection.set({ sourceId: null, group: "", channel: "", line: 0 });
}

/** The group labels of a playlist in first-seen order; channels without a group use the empty string. */
export function liveGroups(channels: readonly { group?: string | null }[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const channel of channels) {
    const group = channel.group ?? "";
    if (!seen.has(group)) {
      seen.add(group);
      out.push(group);
    }
  }
  return out;
}

/** Whether a configured source still exists. */
export function hasLiveSource(id: string | null): boolean {
  return !!id && findLiveSource(id) !== null;
}

/** All live sources (shorthand for components that also import store helpers). */
export function configuredLiveSources(): LiveSourceRecord[] {
  return liveSources();
}
