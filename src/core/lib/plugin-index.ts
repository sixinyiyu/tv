// A plugin repository: an `index.json` written by `ntvp publish --index` (plugin-sdk/src/commands/publish.mjs).
// This file holds the rules the app applies when reading one; plugin-sdk mirrors INDEX_FORMAT and CAPABILITIES
// (plugin-sdk/test/mirrors.test.mjs, publish.test.mjs), so keep those declarations plain literals.
import type { Capability } from "ntv-native";

/** The index format version the app reads; a newer repository asks the user to update the app. */
export const INDEX_FORMAT = 2;

/** The extension points an index entry may announce (the host's `Capability`). */
const CAPABILITIES: readonly Capability[] = ["catalog", "source", "resolver", "theme", "live", "music"];

/** Why an index was refused (mapped to `plugins.index.*` texts by the UI). */
export type PluginIndexError = "not_index" | "too_new" | "too_old" | "no_name" | "no_plugins";

/** One plugin listed by a repository. */
export interface PluginIndexEntry {
  /** Absolute address of the plugin script, resolved against the repository's index address. */
  url: string;
  /** Name in the language the index was read in (the `name:<language>` field when the manifest wrote one). */
  name: string;
  description: string;
  /** The extension points the entry announces. */
  provides: Capability[];
}

/** A validated plugin repository index. */
export interface PluginIndex {
  name: string;
  description: string;
  plugins: PluginIndexEntry[];
}

export type PluginIndexResult = { ok: true; index: PluginIndex } | { ok: false; error: PluginIndexError };

/** A trimmed non-empty string, or "" for anything else. */
function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** A field from an index object or entry, preferring its `<field>:<language>` translation when present. */
function localized(obj: Record<string, unknown>, field: string, language: string): string {
  if (language) {
    const translated = text(obj[`${field}:${language}`]);
    if (translated) return translated;
  }
  return text(obj[field]);
}

/** The entry's capabilities, kept to the ones the host knows (an unknown one is ignored, as nsh does for keys it cannot read). */
function capabilitiesOf(value: unknown): Capability[] {
  if (!Array.isArray(value)) return [];
  const found: Capability[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") continue;
    const capability = CAPABILITIES.find((candidate) => candidate === raw);
    if (capability && !found.includes(capability)) found.push(capability);
  }
  return found;
}

/** Resolves an entry's address against the repository index address; only http(s) addresses are accepted. */
function resolveEntryUrl(repositoryUrl: string, raw: string): string | null {
  if (!raw) return null;
  try {
    const resolved = new URL(raw, repositoryUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

/**
 * Normalizes what the user typed as a repository address: an http(s) URL, with `index.json`
 * appended when the address names a directory instead of the file itself.
 */
export function normalizeRepositoryUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  url.hash = "";
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = /\.json$/i.test(path) ? path : `${path}/index.json`;
  return url.toString();
}

/**
 * Validates a parsed `index.json` and returns its entries, skipping malformed ones
 * (an entry without an address, a name or a known capability); the rest of the repository still lists.
 */
export function parsePluginIndex(raw: unknown, repositoryUrl: string, language: string): PluginIndexResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { ok: false, error: "too_old" };
  const root = raw as Record<string, unknown>;
  const format = root.ntvPluginIndex;
  if (typeof format !== "number" || !Number.isFinite(format)) return { ok: false, error: "too_old" };
  if (format > INDEX_FORMAT) return { ok: false, error: "too_new" };
  if (format < INDEX_FORMAT) return { ok: false, error: "too_old" };

  const name = text(root.name);
  if (!name) return { ok: false, error: "no_name" };
  if (!Array.isArray(root.plugins)) return { ok: false, error: "no_plugins" };

  const plugins: PluginIndexEntry[] = [];
  for (const item of root.plugins) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
    const entry = item as Record<string, unknown>;
    const url = resolveEntryUrl(repositoryUrl, text(entry.url));
    const entryName = localized(entry, "name", language);
    const provides = capabilitiesOf(entry.provides);
    if (!url || !entryName || provides.length === 0) continue;
    plugins.push({
      url,
      name: entryName,
      description: localized(entry, "description", language),
      provides,
    });
  }

  return {
    ok: true,
    index: {
      name,
      description: localized(root, "description", language),
      plugins,
    },
  };
}
