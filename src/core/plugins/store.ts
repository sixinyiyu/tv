// Persisted plugin state: installed (remote) plugins, repository addresses, plugin-level settings,
// and which catalog plugin feeds the home page. Built-in plugins come from the native side and are not stored here.
// Storage keys carry a version; a shape change moves to a new key (no migrations), as src/README.md asks.
import { persisted } from "../store/persist";

/** A plugin installed from a repository (its script source is the manifest + code the host hands to Plugins.*). */
export interface InstalledPluginRecord {
  /** The plugin script text as downloaded; `Plugins.manifest` parses its declaration block. */
  source: string;
  /** The repository whose index listed the plugin, when it came from one. */
  repositoryUrl?: string;
  /** The absolute address the script was downloaded from. */
  url?: string;
  /** Milliseconds since the epoch. */
  installedAt: number;
}

export type InstalledPluginMap = Record<string, InstalledPluginRecord>;

/** A plugin repository the user added (its index.json is fetched when the plugins page opens). */
export interface PluginRepository {
  url: string;
  addedAt: number;
}

/** Plugin-level settings (`@setting`), by plugin id. */
export type PluginConfigMap = Record<string, Record<string, string>>;

export const PLUGINS_STORAGE_KEY = "ntv.plugins.v1";
export const PLUGIN_REPOS_STORAGE_KEY = "ntv.plugin-repos.v1";
export const PLUGIN_CONFIGS_STORAGE_KEY = "ntv.plugin-configs.v1";
export const PLUGIN_HOME_CATALOG_STORAGE_KEY = "ntv.plugin-home-catalog.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseInstalled(raw: unknown): InstalledPluginMap | null {
  if (!isRecord(raw)) return null;
  const out: InstalledPluginMap = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!isRecord(value)) continue;
    if (typeof value.source !== "string" || !value.source.trim()) continue;
    out[id] = {
      source: value.source,
      repositoryUrl: typeof value.repositoryUrl === "string" && value.repositoryUrl ? value.repositoryUrl : undefined,
      url: typeof value.url === "string" && value.url ? value.url : undefined,
      installedAt: typeof value.installedAt === "number" && Number.isFinite(value.installedAt) ? value.installedAt : 0,
    };
  }
  return out;
}

function parseRepositories(raw: unknown): PluginRepository[] | null {
  if (!Array.isArray(raw)) return null;
  const out: PluginRepository[] = [];
  for (const value of raw) {
    if (!isRecord(value) || typeof value.url !== "string" || !value.url) continue;
    if (out.some((repo) => repo.url === value.url)) continue;
    out.push({
      url: value.url,
      addedAt: typeof value.addedAt === "number" && Number.isFinite(value.addedAt) ? value.addedAt : 0,
    });
  }
  return out;
}

function parseConfigs(raw: unknown): PluginConfigMap | null {
  if (!isRecord(raw)) return null;
  const out: PluginConfigMap = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!isRecord(value)) continue;
    const config: Record<string, string> = {};
    for (const [name, text] of Object.entries(value)) {
      if (typeof text === "string") config[name] = text;
    }
    out[id] = config;
  }
  return out;
}

function parseHomeCatalog(raw: unknown): string | null {
  return typeof raw === "string" ? raw : null;
}

const installedStore = persisted<InstalledPluginMap>(PLUGINS_STORAGE_KEY, {}, parseInstalled);
const repositoriesStore = persisted<PluginRepository[]>(PLUGIN_REPOS_STORAGE_KEY, [], parseRepositories);
const configsStore = persisted<PluginConfigMap>(PLUGIN_CONFIGS_STORAGE_KEY, {}, parseConfigs);
const homeCatalogStore = persisted<string>(PLUGIN_HOME_CATALOG_STORAGE_KEY, "", parseHomeCatalog);

/** Installed remote plugins by id (reactive). */
export function installedPlugins(): InstalledPluginMap {
  return installedStore.get();
}

/** Records (or replaces) a remote plugin. */
export function saveInstalledPlugin(id: string, record: InstalledPluginRecord): void {
  installedStore.update((current) => ({ ...current, [id]: record }));
}

/** Removes a remote plugin record together with its settings and, if it fed the home page, that choice. */
export function removeInstalledPlugin(id: string): void {
  installedStore.update((current) => {
    if (!(id in current)) return current;
    const next = { ...current };
    delete next[id];
    return next;
  });
  configsStore.update((current) => {
    if (!(id in current)) return current;
    const next = { ...current };
    delete next[id];
    return next;
  });
  if (homeCatalogStore.get() === id) homeCatalogStore.set("");
}

/** The plugin repositories the user added (reactive). */
export function pluginRepositories(): PluginRepository[] {
  return repositoriesStore.get();
}

/** Whether `url` is already one of the added repositories. */
export function hasRepository(url: string): boolean {
  return repositoriesStore.get().some((repo) => repo.url === url);
}

/** Adds a repository address (the caller normalized and checked it). */
export function addPluginRepository(url: string): void {
  repositoriesStore.update((current) => {
    if (current.some((repo) => repo.url === url)) return current;
    return [...current, { url, addedAt: Date.now() }];
  });
}

/** Removes a repository address; plugins already installed from it stay. */
export function removePluginRepository(url: string): void {
  repositoriesStore.update((current) => current.filter((repo) => repo.url !== url));
}

/** Plugin-level settings for `id` (empty when none were saved). */
export function pluginConfigOf(id: string): Record<string, string> {
  return configsStore.get()[id] ?? {};
}

/** Saves plugin-level settings for `id`. */
export function savePluginConfig(id: string, config: Record<string, string>): void {
  configsStore.update((current) => ({ ...current, [id]: config }));
}

/** The catalog plugin the user picked for the home page; "" means the default (Douban when available). */
export function homeCatalogPref(): string {
  return homeCatalogStore.get();
}

/** Persists the home page's catalog plugin id ("" restores the default). */
export function setHomeCatalogPref(id: string): void {
  if (homeCatalogStore.get() !== id) homeCatalogStore.set(id);
}
