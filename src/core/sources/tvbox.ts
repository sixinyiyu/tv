// TVBox configuration import helpers: parse single-store or multi-store JSON/JSONC configs and keep
// only the `type: 0/1` MacCMS sites (the TVBox spider/jar and script sites are intentionally ignored).
import { fetchLimitedText } from "../lib";

/** One playable MacCMS site extracted from a TVBox config. */
export interface TvBoxSite {
  name: string;
  api: string;
  type: 0 | 1;
}

export interface TvBoxParseResult {
  sites: TvBoxSite[];
  stores: string[];
  /** Sites ignored because they were not type 0/1 or had no HTTP(S) API. */
  skipped: number;
  /** All `sites` entries seen, including skipped ones. */
  total: number;
}

export interface TvBoxFetchResult {
  sites: TvBoxSite[];
  stores: number;
  skipped: number;
  total: number;
  storeFailures: { url: string; reason: string }[];
}

const MAX_CONFIG_BYTES = 8 * 1024 * 1024;
const MAX_CONFIGS = 64;
const FETCH_CONCURRENCY = 4;
const CONFIG_TIMEOUT_MS = 10_000;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Removes `//` and `/* ... *\/` comments outside JSON strings (TVBox configs are often JSONC). */
export function stripJsonComments(input: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < input.length && input[i] !== "\n" && input[i] !== "\r") i++;
      if (i < input.length) out += input[i];
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < input.length && !(input[i] === "*" && input[i + 1] === "/")) i++;
      if (i < input.length) i++;
      continue;
    }
    out += ch;
  }
  return out;
}

/** Removes trailing commas before `}` or `]` outside strings. */
export function stripTrailingCommas(input: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (j < input.length && /\s/.test(input[j] ?? "")) j++;
      const next = input[j];
      if (next === "}" || next === "]") continue;
    }
    out += ch;
  }
  return out;
}

/** Parses a TVBox JSON/JSONC config body. */
export function parseTvBoxConfig(text: string): unknown {
  const cleaned = stripTrailingCommas(stripJsonComments(text.replace(/^\uFEFF/, "")));
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error("invalid_tvbox_config");
  }
}

function apiHost(api: string): string {
  try {
    return new URL(api).hostname;
  } catch {
    return "TVBox";
  }
}

/** Extracts `type: 0/1` sites and multi-store `urls` from one parsed TVBox config. */
export function extractTvBoxConfig(raw: unknown): TvBoxParseResult {
  const result: TvBoxParseResult = { sites: [], stores: [], skipped: 0, total: 0 };
  if (!isObject(raw)) return result;
  if (Array.isArray(raw.urls)) {
    for (const entry of raw.urls) {
      if (typeof entry === "string" && entry.trim()) result.stores.push(entry.trim());
      else if (isObject(entry) && typeof entry.url === "string" && entry.url.trim()) {
        result.stores.push(entry.url.trim());
      }
    }
  }
  if (!Array.isArray(raw.sites)) return result;
  for (const entry of raw.sites) {
    result.total++;
    if (!isObject(entry)) {
      result.skipped++;
      continue;
    }
    const type = Number(entry.type);
    if (type !== 0 && type !== 1) {
      result.skipped++;
      continue;
    }
    const api = typeof entry.api === "string" ? entry.api.trim() : "";
    if (!/^https?:\/\//i.test(api)) {
      result.skipped++;
      continue;
    }
    const rawName = typeof entry.name === "string" ? entry.name.trim() : "";
    const name = (rawName || apiHost(api)).slice(0, 80);
    result.sites.push({ name, api, type });
  }
  return result;
}

/**
 * Canonicalizes an API URL for duplicate detection, mirroring the MacCMS plugin's endpoint
 * normalization: strip query/fragment and `/at/<format>/`, keep `/from/<line>/`, ensure a
 * trailing slash and a lowercase host.
 */
export function canonicalTvBoxApi(raw: string): string {
  let text = raw.trim();
  const cut = text.search(/[?#]/);
  if (cut >= 0) text = text.slice(0, cut);
  try {
    const url = new URL(text);
    const segments = url.pathname.split("/").filter(Boolean);
    const at = segments.findIndex((segment) => segment.toLowerCase() === "at");
    if (at >= 0 && at + 1 < segments.length) segments.splice(at, 2);
    const path = segments.length > 0 ? `/${segments.join("/")}/` : "/";
    return `${url.protocol}//${url.host.toLowerCase()}${path}`;
  } catch {
    return text.replace(/\/+$/, "/").toLowerCase();
  }
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : String(error);
}

async function fetchConfigText(url: string, signal?: AbortSignal): Promise<string> {
  const timeout = AbortSignal.timeout(CONFIG_TIMEOUT_MS);
  const effective = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const text = await fetchLimitedText(url, MAX_CONFIG_BYTES, effective);
  if (!text.trim()) throw new Error("empty_config");
  return text;
}

/**
 * Downloads a TVBox config, expands multi-store `urls` (up to a bounded depth/count), keeps only
 * type 0/1 sites and deduplicates them by canonical API.
 */
export async function fetchTvBoxSites(url: string, signal?: AbortSignal): Promise<TvBoxFetchResult> {
  const start = url.trim();
  if (!/^https?:\/\//i.test(start)) throw new Error("invalid_url");
  const queue: string[] = [start];
  const visited = new Set<string>();
  const rawSites: TvBoxSite[] = [];
  const storeFailures: { url: string; reason: string }[] = [];
  let stores = 0;
  let skipped = 0;
  let total = 0;

  while (queue.length > 0 && visited.size < MAX_CONFIGS) {
    const batch: string[] = [];
    while (queue.length > 0 && batch.length < FETCH_CONCURRENCY && visited.size < MAX_CONFIGS) {
      const next = queue.shift()!;
      if (visited.has(next)) continue;
      visited.add(next);
      batch.push(next);
    }
    if (batch.length === 0) break;
    const results = await Promise.all(
      batch.map(async (configUrl): Promise<{ url: string; parsed?: unknown; error?: string }> => {
        try {
          return { url: configUrl, parsed: parseTvBoxConfig(await fetchConfigText(configUrl, signal)) };
        } catch (error) {
          return { url: configUrl, error: errorText(error) };
        }
      }),
    );
    for (const result of results) {
      if (result.error !== undefined) {
        if (result.url === start) throw new Error(result.error);
        storeFailures.push({ url: result.url, reason: result.error });
        continue;
      }
      stores++;
      const extracted = extractTvBoxConfig(result.parsed);
      total += extracted.total;
      skipped += extracted.skipped;
      rawSites.push(...extracted.sites);
      for (const next of extracted.stores) {
        if (!visited.has(next) && visited.size + queue.length < MAX_CONFIGS) queue.push(next);
      }
    }
  }

  const seen = new Set<string>();
  const sites: TvBoxSite[] = [];
  for (const site of rawSites) {
    const key = canonicalTvBoxApi(site.api);
    if (seen.has(key)) continue;
    seen.add(key);
    sites.push(site);
  }
  return { sites, stores, skipped, total, storeFailures };
}
