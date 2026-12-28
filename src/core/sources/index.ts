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
import {
  detachSourceFromTvBoxTopics,
  findTvBoxTopic,
  findTvBoxTopicByUrl,
  removeTvBoxTopic,
  saveTvBoxTopic,
  tvboxTopics,
  type TvBoxLiveEntry,
  type TvBoxTopicRecord,
} from "./tvbox-topic";

export {
  SOURCES_STORAGE_KEY,
  addPlaybackSource,
  findPlaybackSource,
  playbackSources,
  removePlaybackSource,
  type PlaybackSourceRecord,
} from "./store";
export { canonicalTvBoxApi } from "./tvbox";
export {
  TVBOX_TOPICS_STORAGE_KEY,
  detachSourceFromTvBoxTopics,
  findTvBoxTopic,
  findTvBoxTopicByUrl,
  removeTvBoxTopic,
  saveTvBoxTopic,
  tvboxTopics,
  type TvBoxLiveEntry,
  type TvBoxTopicRecord,
} from "./tvbox-topic";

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

let topicSeed = 1;

function nextTopicId(): string {
  return `tvbox-topic-${Date.now().toString(36)}-${topicSeed++}`;
}

function topicNameFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const last = parsed.pathname.split("/").filter(Boolean).pop();
    if (last) {
      const decoded = decodeURIComponent(last).replace(/\.(json|jsonc)$/i, "").trim();
      if (decoded) return decoded.slice(0, 80);
    }
    return parsed.host || "TVBox";
  } catch {
    return "TVBox";
  }
}

function liveEntriesOf(plan: Awaited<ReturnType<typeof TvBox.fetchSites>>): TvBoxLiveEntry[] {
  return plan.lives.map((live, index) => ({
    id: `live-${index + 1}`,
    name: live.name.trim() || `直播 ${index + 1}`,
    url: live.url,
    kind: live.type,
    ...(live.ua ? { ua: live.ua } : {}),
    ...(live.epg ? { epg: live.epg } : {}),
    ...(live.logo ? { logo: live.logo } : {}),
    ...(live.playerType ? { playerType: live.playerType } : {}),
  }));
}

export interface TvBoxImportResult {
  added: number;
  duplicates: number;
  failed: { name: string; reason: string }[];
  skipped: number;
  total: number;
  stores: number;
  storeFailures: { url: string; reason: string }[];
  topicId: string | null;
  hasLive: boolean;
  liveCount: number;
}

/**
 * Imports a TVBox single/multi-store config: only type 0/1 sites are kept, converted into built-in
 * MacCMS playback sources, and existing sources are skipped by canonical API. Live playlist
 * metadata is persisted as a TVBox topic immediately; playlists are never fetched here, so the
 * import does not wait on live sources.
 */
export async function importTvBoxConfig(
  url: string,
  language: string,
  signal?: AbortSignal,
): Promise<TvBoxImportResult> {
  const plugin = sourcePlugins(language).find((entry) => entry.id === "maccms");
  if (!plugin) throw new Error("apple_cms_plugin_missing");
  const configUrl = url.trim();
  const plan = await TvBox.fetchSites(configUrl);
  const existingByKey = new Map<string, string>();
  for (const source of playbackSources()) {
    if (source.pluginId !== plugin.id) continue;
    const key = canonicalTvBoxApi(source.config.api ?? "");
    if (!existingByKey.has(key)) existingByKey.set(key, source.id);
  }
  let duplicates = 0;
  const pending: { key: string; name: string; api: string }[] = [];
  const sourceIds: string[] = [];
  for (const site of plan.sites) {
    const key = canonicalTvBoxApi(site.api);
    const existingId = existingByKey.get(key);
    if (existingId) {
      duplicates++;
      sourceIds.push(existingId);
      continue;
    }
    pending.push({ key, name: site.name, api: site.api });
  }
  let added = 0;
  const failed: { name: string; reason: string }[] = [];
  for (const site of pending) {
    if (signal?.aborted) break;
    const id = nextSourceId();
    addPlaybackSource({
      id,
      pluginId: plugin.id,
      name: site.name.trim() || plugin.name,
      config: { api: site.api },
      addedAt: Date.now(),
    });
    existingByKey.set(site.key, id);
    sourceIds.push(id);
    added++;
  }
  const lives = liveEntriesOf(plan);
  const hasLive = plan.hasLive || lives.length > 0;
  const existingTopic = findTvBoxTopicByUrl(configUrl);
  let topicId: string | null = null;
  if (existingTopic || sourceIds.length > 0 || hasLive) {
    topicId = existingTopic?.id ?? nextTopicId();
    const topic: TvBoxTopicRecord = {
      id: topicId,
      name: existingTopic?.name ?? topicNameFromUrl(configUrl),
      configUrl,
      importedAt: Date.now(),
      hasLive,
      sourceIds: [...new Set(sourceIds)],
      lives,
    };
    saveTvBoxTopic(topic);
  }
  return {
    added,
    duplicates,
    failed,
    skipped: plan.skipped,
    total: plan.total,
    stores: plan.stores,
    storeFailures: plan.storeFailures,
    topicId,
    hasLive,
    liveCount: lives.length,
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
  detachSourceFromTvBoxTopics(id);
  removeHomeCache(virtualCatalogId);
  removeHistoryByPlugin(virtualCatalogId);
  if (homeCatalogPref() === virtualCatalogId) setHomeCatalogPref("");
  const active = playbackSession();
  if (active?.items.some((item) => item.sourceId === id)) clearPlayback();
}

/** Deletes a TVBox topic and its still-referenced playback sources. */
export function deleteTvBoxTopic(topicId: string): void {
  const topic = findTvBoxTopic(topicId);
  if (!topic) return;
  removeTvBoxTopic(topicId);
  for (const sourceId of topic.sourceIds) {
    if (!tvboxTopics().some((item) => item.sourceIds.includes(sourceId))) deletePlaybackSource(sourceId);
  }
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
