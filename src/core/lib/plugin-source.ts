// Downloading plugin scripts and repository indexes from the network.
// The app fetches them with the standard `fetch` (allowed: nsh.json declares no capabilities);
// the sizes are capped so a hostile or broken address cannot exhaust memory.

/** Largest plugin script the app downloads; plugin-sdk mirrors it (plugin-sdk/src/commands/build.mjs). */
export const MAX_SIZE = 512 * 1024;

/** Largest repository index the app downloads. */
export const MAX_INDEX_SIZE = 1024 * 1024;

export type PluginDownloadErrorCode = "http" | "network" | "too_large" | "empty";

/** A download that did not produce usable text. */
export class PluginDownloadError extends Error {
  readonly code: PluginDownloadErrorCode;

  constructor(code: PluginDownloadErrorCode, message?: string) {
    super(message ?? code);
    this.name = "PluginDownloadError";
    this.code = code;
  }
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : String(error);
}

function byteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

/** Fetches `url` as text, rejecting non-2xx responses and bodies over `limit` bytes before buffering them all. */
export async function fetchLimitedText(url: string, limit: number, signal?: AbortSignal): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new PluginDownloadError("network", errorText(error));
  }
  if (!response.ok) throw new PluginDownloadError("http", `HTTP ${response.status}`);
  const declared = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > limit) throw new PluginDownloadError("too_large");
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > limit) {
          await reader.cancel().catch(() => {});
          throw new PluginDownloadError("too_large");
        }
        chunks.push(value);
      }
    } catch (error) {
      if (error instanceof PluginDownloadError) throw error;
      if (signal?.aborted) throw error;
      throw new PluginDownloadError("network", errorText(error));
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder().decode(bytes);
  }
  let body: string;
  try {
    body = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new PluginDownloadError("network", errorText(error));
  }
  if (byteLength(body) > limit) throw new PluginDownloadError("too_large");
  return body;
}

async function fetchText(url: string, limit: number, signal?: AbortSignal): Promise<string> {
  return fetchLimitedText(url, limit, signal);
}

/** Downloads a plugin script. */
export async function fetchPluginSource(url: string, signal?: AbortSignal): Promise<string> {
  const body = await fetchText(url, MAX_SIZE, signal);
  if (!body.trim()) throw new PluginDownloadError("empty");
  return body;
}

/** Downloads and parses a repository `index.json` (the caller applies `parsePluginIndex`). */
export async function fetchPluginIndex(repositoryUrl: string, signal?: AbortSignal): Promise<unknown> {
  const body = await fetchText(repositoryUrl, MAX_INDEX_SIZE, signal);
  try {
    return JSON.parse(body) as unknown;
  } catch (error) {
    throw new PluginDownloadError("network", errorText(error));
  }
}
