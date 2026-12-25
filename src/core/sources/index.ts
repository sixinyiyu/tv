// Playback source helpers on top of the plugin registry: which plugins provide `source`, validating
// a new instance, and turning a stored source record into its plugin info.
import { validateSourceInstance, type PluginInfo } from "../plugins";
import { listPlugins } from "../plugins";
import { errorMessage } from "../lib";
import { canonicalTvBoxApi, fetchTvBoxSites, type TvBoxSite } from "./tvbox";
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

const TVBOX_VALIDATE_CONCURRENCY = 4;

/**
 * Imports a TVBox single/multi-store config: only type 0/1 sites are kept, converted into built-in
 * MacCMS playback sources (validated first), and existing sources are skipped by canonical API.
 */
export async function importTvBoxConfig(
  url: string,
  language: string,
  signal?: AbortSignal,
): Promise<TvBoxImportResult> {
  const plugin = sourcePlugins(language).find((entry) => entry.id === "maccms");
  if (!plugin) throw new Error("apple_cms_plugin_missing");
  const plan = await fetchTvBoxSites(url, signal);
  const existing = new Set(
    playbackSources()
      .filter((source) => source.pluginId === plugin.id)
      .map((source) => canonicalTvBoxApi(source.config.api ?? "")),
  );
  let duplicates = 0;
  const pending: TvBoxSite[] = [];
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
  let cursor = 0;
  async function worker() {
    while (cursor < pending.length) {
      if (signal?.aborted) return;
      const site = pending[cursor++];
      try {
        await createPlaybackSource(plugin!, site.name, { api: site.api }, signal);
        added++;
      } catch (error) {
        const reason = errorMessage(error);
        if (reason === "duplicate") duplicates++;
        else failed.push({ name: site.name, reason });
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(TVBOX_VALIDATE_CONCURRENCY, pending.length) }, () => worker()),
  );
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
