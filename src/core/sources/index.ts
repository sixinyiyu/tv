// Playback source helpers on top of the plugin registry: which plugins provide `source`, validating
// a new instance, and turning a stored source record into its plugin info.
import { TvBox } from "ntv-native";
import { validateSourceInstance, type PluginInfo } from "../plugins";
import { homeCatalogPref, listPlugins, removeHomeCache, setHomeCatalogPref } from "../plugins";
import { removeHistoryByPlugin } from "../playback/history";
import { clearPlayback, playbackSession } from "../playback/session";
import { canonicalTvBoxApi } from "./tvbox";
import {
  addPlaybackSource,
  findPlaybackSource,
  hasDuplicateSource,
  playbackSources,
  removePlaybackSource,
  type PlaybackSourceRecord,
} from "./store";

export {
  SOURCES_STORAGE_KEY,
  addPlaybackSource,
  findPlaybackSource,
  playbackSources,
  removePlaybackSource,
  type PlaybackSourceRecord,
} from "./store";
export {
  canonicalTvBoxApi,
  extractTvBoxConfig,
  fetchTvBoxSites,
  parseTvBoxConfig,
  stripJsonComments,
  stripTrailingCommas,
  type TvBoxFetchResult,
  type TvBoxParseResult,
  type TvBoxSite,
} from "./tvbox";

/** Plugins that provide the `source` extension point (built-in MacCMS / WebDAV and remote ones). */
export function sourcePlugins(language: string): PluginInfo[] {
  return listPlugins(language).filter((plugin) => plugin.provides.includes("source"));
}

/** Resolves the plugin behind a stored playback source. */
export function sourcePlugin(record: PlaybackSourceRecord, language: string): PluginInfo | null {
  return listPlugins(language).find((plugin) => plugin.id === record.pluginId) ?? null;
}

let sourceSeed = 1;

function nextSourceId(): string {
  const id = `source-${Date.now().toString(36)}-${sourceSeed++}`;
  return id;
}

export interface TvBoxImportResult {
  added: number;
  duplicates: number;
  failed: { name: string; reason: string }[];
  skipped: number;
  total: number;
  stores: number;
  storeFailures: { url: string; reason: string }[];
}

/**
 * Imports a TVBox single/multi-store config: only type 0/1 sites are kept, converted into built-in
 * MacCMS playback sources, and existing sources are skipped by canonical API. Sources are added
 * immediately (connections are checked lazily when a title is matched/played), so importing a
 * multi-store config does not block on dozens of network timeouts.
 */
export async function importTvBoxConfig(
  url: string,
  language: string,
  signal?: AbortSignal,
): Promise<TvBoxImportResult> {
  const plugin = sourcePlugins(language).find((entry) => entry.id === "maccms");
  if (!plugin) throw new Error("apple_cms_plugin_missing");
  const plan = await TvBox.fetchSites(url);
  const existing = new Set(
    playbackSources()
      .filter((source) => source.pluginId === plugin.id)
      .map((source) => canonicalTvBoxApi(source.config.api ?? "")),
  );
  let duplicates = 0;
  const pending: { name: string; api: string }[] = [];
  for (const site of plan.sites) {
    const key = canonicalTvBoxApi(site.api);
    if (existing.has(key)) {
      duplicates++;
      continue;
    }
    existing.add(key);
    pending.push(site);
  }
  let added = 0;
  const failed: { name: string; reason: string }[] = [];
  for (const site of pending) {
    if (signal?.aborted) break;
    addPlaybackSource({
      id: nextSourceId(),
      pluginId: plugin.id,
      name: site.name.trim() || plugin.name,
      config: { api: site.api },
      addedAt: Date.now(),
    });
    added++;
  }
  return {
    added,
    duplicates,
    failed,
    skipped: plan.skipped,
    total: plan.total,
    stores: plan.stores,
    storeFailures: plan.storeFailures,
  };
}

/**
 * Removes a playback source and the derived data of its virtual TVBox catalog: home cache, catalog
 * history, home-source preference and an active playback session using that source. Douban and
 * other catalog histories are not touched.
 */
export function deletePlaybackSource(id: string): void {
  const record = findPlaybackSource(id);
  if (!record) return;
  const virtualCatalogId = `tvbox:${id}`;
  removePlaybackSource(id);
  removeHomeCache(virtualCatalogId);
  removeHistoryByPlugin(virtualCatalogId);
  if (homeCatalogPref() === virtualCatalogId) setHomeCatalogPref("");
  const active = playbackSession();
  if (active?.items.some((item) => item.sourceId === id)) clearPlayback();
}

/** Validates a new source instance (test connection) and saves it when it passes. */
export async function createPlaybackSource(
  plugin: PluginInfo,
  name: string,
  config: Record<string, string>,
  signal?: AbortSignal,
): Promise<PlaybackSourceRecord> {
  if (hasDuplicateSource(plugin.id, config)) {
    throw new Error("duplicate");
  }
  const tidied = await validateSourceInstance(plugin, config, signal);
  const record: PlaybackSourceRecord = {
    id: nextSourceId(),
    pluginId: plugin.id,
    name: name.trim() || plugin.name,
    config: tidied ?? config,
    addedAt: Date.now(),
  };
  addPlaybackSource(record);
  return record;
}
