// Live TV sources as the UI sees them: the configured source list, the live plugins that can
// provide a source (`live` extension point), fetching a source's channel playlist, and the live
// page's current source/channel/line selection (kept in memory while the app runs).
import { signal } from "nsh";
import { Lives } from "ntv-native";
import { createLiveRef, listPlugins, type PluginInfo } from "../plugins";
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

/** Fetches and parses a live source's playlist through its plugin (`live.channels()`). */
export function fetchLivePlaylist(
  plugin: PluginInfo,
  config: Record<string, string>,
  signal?: AbortSignal,
) {
  return Lives.channels(createLiveRef(plugin, config, signal));
}

/** Fetches the playlist of a configured live source; fails when its plugin is gone. */
export function fetchLiveSourcePlaylist(source: LiveSourceRecord, language: string, signal?: AbortSignal) {
  const plugin = livePluginOf(source, language);
  if (!plugin) return Promise.reject(new Error(`live plugin not found: ${source.pluginId}`));
  return fetchLivePlaylist(plugin, source.config, signal);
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
