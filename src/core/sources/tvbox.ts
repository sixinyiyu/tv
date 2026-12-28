// TVBox config fetching/parsing lives in native Rust (TvBox.fetchSites); JS only keeps the API
// canonicalization used to de-duplicate imported playback sources against existing records.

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
