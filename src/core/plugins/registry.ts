// The plugin registry as the UI sees it: built-in plugins from the native host, remote plugins installed from
// repositories, their plugin-level settings, and the Catalog/Sources calls made with a PluginRef.
import {
  Catalog,
  Plugins,
  Sources,
  TvBox,
  type BuiltinPlugin,
  type Capability,
  type CatalogPage,
  type Channel,
  type ConfigField,
  type MatchTarget,
  type Media,
  type MediaDetail,
  type MediaPage,
  type PluginManifest,
  type PluginRef,
  type Resolved,
  type Section,
  type SourceDetail,
  type SourcePage,
  type SourceSearchCandidate,
} from "ntv-native";
import { uiLanguage } from "../i18n";
import { errorMessage } from "../lib/error";
import {
  normalizeRepositoryUrl,
  parsePluginIndex,
  type PluginIndex,
  type PluginIndexEntry,
  type PluginIndexError,
} from "../lib/plugin-index";
import { fetchPluginIndex, fetchPluginSource, PluginDownloadError } from "../lib/plugin-source";
import { playbackSources } from "../sources/store";
import { cachedHomeSections, saveHomeCache } from "./home-cache";
import { sectionHasContent } from "./section-content";
import {
  addPluginRepository,
  hasRepository,
  homeCatalogPref,
  installedPlugins,
  pluginConfigOf,
  removeInstalledPlugin,
  removePluginRepository,
  saveInstalledPlugin,
  setHomeCatalogPref,
} from "./store";

/** Where a plugin came from: shipped with the app, or installed from a repository. */
export type PluginOrigin = "builtin" | "subscribed";

/** Everything the UI needs to show a plugin and to call it. */
export interface PluginInfo {
  id: string;
  name: string;
  version: number;
  description: string;
  provides: Capability[];
  hosts: string[];
  settings: ConfigField[];
  manifest: PluginManifest;
  /** The plugin script text (the manifest declaration block included). */
  source: string;
  origin: PluginOrigin;
  repositoryUrl?: string;
  url?: string;
  /** Inline settings for virtual catalog entries (e.g. an imported TVBox/MacCMS site). */
  config?: Record<string, string>;
}

/** The built-in catalog plugin the home page uses until the user picks another. */
export const DEFAULT_HOME_CATALOG_ID = "douban";

let builtinCache: { language: string; plugins: BuiltinPlugin[] } | null = null;

/** Built-in plugins for `language`, read from the native host once per language. */
function builtinPlugins(language: string): BuiltinPlugin[] {
  if (builtinCache?.language !== language) {
    let plugins: BuiltinPlugin[] = [];
    try {
      plugins = Plugins.builtins(language);
    } catch (error) {
      console.warn("reading the built-in plugins failed", error);
    }
    builtinCache = { language, plugins };
  }
  return builtinCache.plugins;
}

function infoFromManifest(
  source: string,
  manifest: PluginManifest,
  origin: PluginOrigin,
  extra?: { repositoryUrl?: string; url?: string },
): PluginInfo {
  return {
    id: manifest.id,
    name: manifest.name || manifest.id,
    version: manifest.version,
    description: manifest.description ?? "",
    provides: manifest.provides ?? [],
    hosts: manifest.hosts ?? [],
    settings: manifest.settings ?? [],
    manifest,
    source,
    origin,
    repositoryUrl: extra?.repositoryUrl,
    url: extra?.url,
  };
}

/** Every plugin the app can call right now: the built-ins, then the remote ones installed from repositories. */
export function listPlugins(language: string): PluginInfo[] {
  const out: PluginInfo[] = [];
  for (const builtin of builtinPlugins(language)) {
    out.push(infoFromManifest(builtin.source, builtin.manifest, "builtin"));
  }
  for (const [id, record] of Object.entries(installedPlugins())) {
    try {
      const manifest = Plugins.manifest(record.source, language);
      out.push(
        infoFromManifest(record.source, manifest, "subscribed", {
          repositoryUrl: record.repositoryUrl,
          url: record.url,
        }),
      );
    } catch (error) {
      console.warn(`plugin ${id} can no longer be read`, error);
    }
  }
  return out;
}

/** The plugins that provide a media library (the home page's source candidates). */
export function catalogPlugins(language: string): PluginInfo[] {
  const plugins = listPlugins(language);
  const catalogs = plugins.filter((plugin) => plugin.provides.includes("catalog") && plugin.id !== "maccms");
  const maccms = plugins.find((plugin) => plugin.id === "maccms" && plugin.provides.includes("catalog"));
  if (!maccms) return catalogs;
  // Every imported/configured MacCMS playback source (TVBox type 0/1 sites included) is also a
  // selectable home catalog, backed by the same plugin script with its API config inlined.
  const virtual = playbackSources()
    .filter((source) => source.pluginId === "maccms" && (source.config.api ?? "").trim())
    .map((source) => {
      const id = `tvbox:${source.id}`;
      return {
        ...maccms,
        id,
        name: source.name,
        manifest: { ...maccms.manifest, id, name: source.name },
        config: { api: (source.config.api ?? "").trim() },
      };
    });
  return [...catalogs, ...virtual];
}

/** Finds a real or virtual catalog plugin (e.g. an imported TVBox site) by id. */
export function findPluginById(language: string, id: string): PluginInfo | null {
  return listPlugins(language).find((plugin) => plugin.id === id) ?? catalogPlugins(language).find((plugin) => plugin.id === id) ?? null;
}

/** The catalog plugin feeding the home page: the user's pick, else Douban, else the first catalog plugin. */
export function homeCatalog(language: string): PluginInfo | null {
  const catalogs = catalogPlugins(language);
  const preferred = homeCatalogPref();
  return (
    catalogs.find((plugin) => plugin.id === preferred) ??
    catalogs.find((plugin) => plugin.id === DEFAULT_HOME_CATALOG_ID) ??
    catalogs[0] ??
    null
  );
}

/** The catalog plugin's required settings that have not been filled in yet. */
export function missingSettings(plugin: PluginInfo): ConfigField[] {
  const config = plugin.config ?? pluginConfigOf(plugin.id);
  return plugin.settings.filter((field) => {
    if (field.optional || field.kind === "bool" || field.kind === "select") return false;
    return !(config[field.name] ?? "").trim();
  });
}

let ticketSeed = 1;

/** Allocates the cancellation ticket a plugin call carries (u32 on the native side). */
function nextTicket(): number {
  const ticket = ticketSeed;
  ticketSeed = ticketSeed >= 0xffffffff ? 1 : ticketSeed + 1;
  return ticket;
}

/** A PluginRef for `plugin` with its saved settings and a fresh cancellation ticket; aborting `signal` cancels the call. */
export function createPluginRef(plugin: PluginInfo, signal?: AbortSignal): PluginRef {
  const ticket = nextTicket();
  if (signal) {
    if (signal.aborted) Plugins.cancel(ticket);
    else signal.addEventListener("abort", () => Plugins.cancel(ticket), { once: true });
  }
  return {
    source: plugin.source,
    config: plugin.config ?? pluginConfigOf(plugin.id),
    cancel: ticket,
    language: uiLanguage(),
  };
}

/** Calls `catalog.home()` on `plugin`. */
export function loadHomeSections(plugin: PluginInfo, signal?: AbortSignal): Promise<Section[]> {
  return Catalog.home(createPluginRef(plugin, signal));
}

/** Stable, secret-free cache key for a catalog plugin's home sections: plugin + language + config hash. */
export function homeCacheKey(plugin: PluginInfo, language: string = uiLanguage()): string {
  const config = plugin.config ?? pluginConfigOf(plugin.id);
  const signature = Object.keys(config)
    .sort()
    .map((key) => `${key}=${config[key] ?? ""}`)
    .join("\u001f");
  let hash = 2166136261;
  for (let index = 0; index < signature.length; index++) {
    hash ^= signature.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${plugin.id}|${language}|${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

interface HomeRequestTask {
  controller: AbortController;
  promise: Promise<Section[]>;
  waiters: Set<symbol>;
}

const homeRequests = new Map<string, HomeRequestTask>();
const PREFETCH_DELAY_MS = 600;

function abortHomeRequest(key: string, task: HomeRequestTask): void {
  task.controller.abort();
  if (homeRequests.get(key) === task) homeRequests.delete(key);
}

/**
 * Loads `Catalog.home()` once per plugin/config/language. Concurrent callers (preview, prefetch, home page)
 * share the same in-flight request; cancelling one waiter only aborts the native request when no waiter remains.
 */
export function loadHomeCatalogSections(plugin: PluginInfo, signal?: AbortSignal): Promise<Section[]> {
  if (signal?.aborted) return Promise.reject(signal.reason ?? new Error("Aborted"));
  const key = homeCacheKey(plugin);
  let task = homeRequests.get(key);
  if (!task) {
    const controller = new AbortController();
    const promise = loadHomeSections(plugin, controller.signal)
      .then((sections) => {
        saveHomeCache(key, sections);
        return sections;
      })
      .finally(() => {
        if (homeRequests.get(key)?.promise === promise) homeRequests.delete(key);
      });
    task = { controller, promise, waiters: new Set() };
    homeRequests.set(key, task);
  }

  const owned = task;
  const waiter = Symbol("home-loader");
  owned.waiters.add(waiter);
  const onAbort = () => {
    owned.waiters.delete(waiter);
    if (owned.waiters.size === 0) abortHomeRequest(key, owned);
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  return owned.promise.finally(() => {
    owned.waiters.delete(waiter);
    signal?.removeEventListener("abort", onAbort);
  });
}

let prefetchTask: { key: string; controller: AbortController; promise: Promise<void> } | null = null;
let prefetchTimer: ReturnType<typeof setTimeout> | null = null;

/** Warms the home cache for a newly selected catalog so switching is instant when it finishes first. */
export function prefetchHomeCatalog(plugin: PluginInfo): Promise<void> {
  if (prefetchTimer) {
    clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }
  const key = homeCacheKey(plugin);
  if (cachedHomeSections(key)) return Promise.resolve();
  if (prefetchTask && prefetchTask.key === key) return prefetchTask.promise;
  prefetchTask?.controller.abort();
  const controller = new AbortController();
  const promise = loadHomeCatalogSections(plugin, controller.signal)
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      if (prefetchTask?.controller === controller) prefetchTask = null;
    });
  prefetchTask = { key, controller, promise };
  return promise;
}

/** Keeps only one deferred prefetch: the focused source is warmed after the focus settles. */
export function scheduleHomePrefetch(plugin: PluginInfo): void {
  cancelHomePrefetch();
  prefetchTimer = setTimeout(() => {
    prefetchTimer = null;
    void prefetchHomeCatalog(plugin);
  }, PREFETCH_DELAY_MS);
}

/** Cancels a scheduled focus prefetch and any still-running prefetch request. */
export function cancelHomePrefetch(): void {
  if (prefetchTimer) {
    clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }
  prefetchTask?.controller.abort();
  prefetchTask = null;
}

/** Calls `catalog.list()` on `plugin`. */
export function loadCatalogList(
  plugin: PluginInfo,
  listId: string,
  page: number,
  signal?: AbortSignal,
): Promise<MediaPage> {
  return Catalog.list(createPluginRef(plugin, signal), listId, page);
}

/** Parses and validates a plugin script's manifest. */
export function readPluginManifest(source: string, language: string): { ok: true; manifest: PluginManifest } | { ok: false; reason: string } {
  try {
    return { ok: true, manifest: Plugins.manifest(source, language) };
  } catch (error) {
    return { ok: false, reason: errorMessage(error) };
  }
}

export type DownloadFailure = "too_large" | "network" | "http" | "empty";

export type DownloadResult = { ok: true; source: string } | { ok: false; error: DownloadFailure; reason: string };

/** Downloads a plugin script (the caller validates it with `checkPluginSource` before asking to add it). */
export async function downloadPluginSource(url: string, signal?: AbortSignal): Promise<DownloadResult> {
  try {
    return { ok: true, source: await fetchPluginSource(url, signal) };
  } catch (error) {
    if (error instanceof PluginDownloadError) {
      const code: DownloadFailure = error.code === "too_large" ? "too_large" : error.code === "http" ? "http" : error.code === "empty" ? "empty" : "network";
      return { ok: false, error: code, reason: error.message };
    }
    return { ok: false, error: "network", reason: errorMessage(error) };
  }
}

export type PluginSourceProblem = "invalid" | "builtin_id" | "existing_id" | "same_script";

export type PluginSourceCheck =
  | { ok: true; manifest: PluginManifest }
  | { ok: false; error: "invalid"; reason: string }
  | { ok: false; error: "builtin_id"; id: string }
  | { ok: false; error: "existing_id"; id: string }
  | { ok: false; error: "same_script"; name: string };

/** Validates a downloaded script and checks its id does not collide with a built-in or installed plugin. */
export function checkPluginSource(source: string, language: string): PluginSourceCheck {
  const parsed = readPluginManifest(source, language);
  if (!parsed.ok) return { ok: false, error: "invalid", reason: parsed.reason };
  const manifest = parsed.manifest;
  if (builtinPlugins(language).some((builtin) => builtin.manifest.id === manifest.id)) {
    return { ok: false, error: "builtin_id", id: manifest.id };
  }
  const existing = installedPlugins()[manifest.id];
  if (existing) {
    return existing.source === source
      ? { ok: false, error: "same_script", name: manifest.name }
      : { ok: false, error: "existing_id", id: manifest.id };
  }
  return { ok: true, manifest };
}

/** Stores a validated plugin script; the caller already ran `checkPluginSource` and got the user's confirmation. */
export function installPluginSource(
  source: string,
  manifest: PluginManifest,
  origin: { repositoryUrl?: string; url?: string },
): PluginInfo {
  saveInstalledPlugin(manifest.id, {
    source,
    repositoryUrl: origin.repositoryUrl,
    url: origin.url,
    installedAt: Date.now(),
  });
  return infoFromManifest(source, manifest, "subscribed", origin);
}

/** Removes a remote plugin, its settings, and its plugin storage. */
export async function uninstallPlugin(id: string): Promise<void> {
  removeInstalledPlugin(id);
  try {
    await Plugins.clearStorage(id);
  } catch (error) {
    console.warn(`clearing the storage of plugin ${id} failed`, error);
  }
}

/** Picks the catalog plugin for the home page ("" restores the default). */
export function chooseHomeCatalog(id: string): void {
  setHomeCatalogPref(id);
}

export type RepositoryError = PluginIndexError | "load_failed" | "url_required" | "url_scheme" | "duplicate";

export type RepositoryLoadResult =
  | { ok: true; index: PluginIndex }
  | { ok: false; error: Exclude<RepositoryError, "url_required" | "url_scheme" | "duplicate">; detail?: string };

/** Fetches and validates a repository's index. */
export async function loadPluginRepository(
  repositoryUrl: string,
  language: string,
  signal?: AbortSignal,
): Promise<RepositoryLoadResult> {
  let raw: unknown;
  try {
    raw = await fetchPluginIndex(repositoryUrl, signal);
  } catch (error) {
    return { ok: false, error: "load_failed", detail: errorMessage(error) };
  }
  const parsed = parsePluginIndex(raw, repositoryUrl, language);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  return parsed;
}

/** Normalizes and adds a repository address the user typed. */
export function addRepository(input: string): { ok: true; url: string } | { ok: false; error: "url_required" | "url_scheme" | "duplicate" } {
  if (!input.trim()) return { ok: false, error: "url_required" };
  const url = normalizeRepositoryUrl(input);
  if (!url) return { ok: false, error: "url_scheme" };
  if (hasRepository(url)) return { ok: false, error: "duplicate" };
  addPluginRepository(url);
  return { ok: true, url };
}

/** Removes a repository address; its installed plugins stay. */
export function deleteRepository(url: string): void {
  removePluginRepository(url);
}

/** Whether an entry of `repositoryUrl` is already installed (matched by the address its script was downloaded from). */
export function isEntryInstalled(repositoryUrl: string, entry: PluginIndexEntry): boolean {
  return Object.values(installedPlugins()).some(
    (record) => record.repositoryUrl === repositoryUrl && record.url === entry.url,
  );
}

/**
 * Best-effort batch search across playback sources. Each source page is scored natively against
 * `target`; failures, rejected results and empty searches are omitted, and only the single best
 * accepted item per source is returned.
 */
export function tryEffortMatchSources(
  sources: PluginRef[],
  keywords: string[],
  target: MatchTarget,
  page = 1,
  concurrency?: number,
): Promise<SourceSearchCandidate[]> {
  return Sources.tryEffortMatchSources(sources, keywords, target, page, concurrency);
}

/** A PluginRef for a playback source instance (its own config) with a fresh cancellation ticket. */
export function createSourceRef(plugin: PluginInfo, config: Record<string, string>, signal?: AbortSignal): PluginRef {
  const ticket = nextTicket();
  if (signal) {
    if (signal.aborted) Plugins.cancel(ticket);
    else signal.addEventListener("abort", () => Plugins.cancel(ticket), { once: true });
  }
  return { source: plugin.source, config, cancel: ticket, language: uiLanguage() };
}

/** A PluginRef for a live source instance (its own config) with a fresh cancellation ticket. */
export function createLiveRef(plugin: PluginInfo, config: Record<string, string>, signal?: AbortSignal): PluginRef {
  const ticket = nextTicket();
  if (signal) {
    if (signal.aborted) Plugins.cancel(ticket);
    else signal.addEventListener("abort", () => Plugins.cancel(ticket), { once: true });
  }
  return { source: plugin.source, config, cancel: ticket, language: uiLanguage() };
}

/** A PluginRef for a music source instance (its own config) with a fresh cancellation ticket. */
export function createMusicRef(plugin: PluginInfo, config: Record<string, string>, signal?: AbortSignal): PluginRef {
  const ticket = nextTicket();
  if (signal) {
    if (signal.aborted) Plugins.cancel(ticket);
    else signal.addEventListener("abort", () => Plugins.cancel(ticket), { once: true });
  }
  return { source: plugin.source, config, cancel: ticket, language: uiLanguage() };
}

/** Calls `catalog.detail()` on `plugin`. */
export function loadMediaDetail(plugin: PluginInfo, id: string, signal?: AbortSignal): Promise<MediaDetail | null> {
  return Catalog.detail(createPluginRef(plugin, signal), id);
}

/** Calls `catalog.related()` on `plugin`. */
export function loadRelated(plugin: PluginInfo, id: string, signal?: AbortSignal): Promise<Media[]> {
  return Catalog.related(createPluginRef(plugin, signal), id);
}

/** Calls `catalog.search()` on `plugin`. */
export function searchCatalog(plugin: PluginInfo, keyword: string, page: number, signal?: AbortSignal): Promise<MediaPage> {
  return Catalog.search(createPluginRef(plugin, signal), keyword, page);
}

/** Tests a playback source instance with `source.validate()` (passing when absent), returning tidied settings or null. */
export function validateSourceInstance(
  plugin: PluginInfo,
  config: Record<string, string>,
  signal?: AbortSignal,
): Promise<Record<string, string> | null> {
  return Sources.validate(createSourceRef(plugin, config, signal));
}

/** Searches a playback source instance. */
export function searchSource(
  plugin: PluginInfo,
  config: Record<string, string>,
  keyword: string,
  page: number,
  signal?: AbortSignal,
): Promise<SourcePage> {
  return Sources.search(createSourceRef(plugin, config, signal), keyword, page);
}

/** Reads one title's lines and episodes from a playback source instance. */
export function detailSource(
  plugin: PluginInfo,
  config: Record<string, string>,
  id: string,
  signal?: AbortSignal,
): Promise<SourceDetail | null> {
  return Sources.detail(createSourceRef(plugin, config, signal), id);
}

/** Resolves a source-owned episode URL into a playable URL and headers. */
export function resolveSourceUrl(
  plugin: PluginInfo,
  config: Record<string, string>,
  url: string,
  signal?: AbortSignal,
): Promise<Resolved | null> {
  return Sources.resolve(createSourceRef(plugin, config, signal), url);
}

/** Whether `plugin` is a virtual TVBox/MacCMS catalog backed by an imported playback source. */
export function isTvBoxCatalog(plugin: PluginInfo): boolean {
  return plugin.id.startsWith("tvbox:") && Boolean(plugin.config?.api?.trim());
}

/** Probes TVBox list ids through the native concurrent probe; returns `null` for non-TVBox plugins. */
export async function probeTvBoxLists(plugin: PluginInfo, ids: string[]): Promise<Map<string, boolean> | null> {
  const api = plugin.config?.api?.trim();
  if (!isTvBoxCatalog(plugin) || !api || ids.length === 0) return null;
  const results = await TvBox.probeChannels(api, ids);
  return new Map(results.map((item) => [item.id, item.ok && item.hasItems]));
}

async function probeCatalogList(plugin: PluginInfo, listId: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const page = await Catalog.list(createPluginRef(plugin, signal), listId, 1);
    return page.items.length > 0;
  } catch {
    return false;
  }
}

async function probeCatalogPage(plugin: PluginInfo, pageId: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const page = await Catalog.page(createPluginRef(plugin, signal), pageId, "{}");
    if (!page) return false;
    return (
      page.sections.some(sectionHasContent) ||
      page.benefits.length > 0 ||
      page.actions.length > 0 ||
      Boolean((page.text ?? "").trim())
    );
  } catch {
    return false;
  }
}

/** Probes named catalog lists for any catalog plugin; each result is true only when page 1 returns items. */
export async function probeCatalogLists(
  plugin: PluginInfo,
  ids: readonly string[],
  signal?: AbortSignal,
): Promise<Map<string, boolean>> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return new Map();
  if (isTvBoxCatalog(plugin)) {
    const native = await probeTvBoxLists(plugin, unique);
    if (native) return native;
  }
  const entries = await Promise.all(
    unique.map(async (id) => [id, await probeCatalogList(plugin, id, signal)] as const),
  );
  return new Map(entries);
}

/** Filters channels whose list/page target has no content for any catalog plugin. */
export async function probeCatalogChannels(
  plugin: PluginInfo,
  channels: readonly Channel[],
  signal?: AbortSignal,
): Promise<Channel[]> {
  const listIds = [...new Set(channels.flatMap((channel) => (channel.list ? [channel.list] : [])))];
  const pageIds = [...new Set(channels.flatMap((channel) => (channel.page ? [channel.page] : [])))];
  const [lists, pageChecks] = await Promise.all([
    probeCatalogLists(plugin, listIds, signal),
    Promise.all(pageIds.map(async (id) => [id, await probeCatalogPage(plugin, id, signal)] as const)),
  ]);
  const pages = new Map(pageChecks);
  return channels.filter((channel) => {
    if (channel.list) return lists.get(channel.list) === true;
    if (channel.page) return pages.get(channel.page) === true;
    return true;
  });
}

/** Calls `catalog.channels()` on `plugin` (empty when the plugin declares none). */
export function loadCatalogChannels(plugin: PluginInfo, signal?: AbortSignal): Promise<Channel[]> {
  return Catalog.channels(createPluginRef(plugin, signal));
}

/** Calls `catalog.page()` on `plugin` with the given options (e.g. `{ chip, sort }`). */
export function loadCatalogPage(
  plugin: PluginInfo,
  pageId: string,
  options: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<CatalogPage | null> {
  return Catalog.page(createPluginRef(plugin, signal), pageId, JSON.stringify(options));
}
