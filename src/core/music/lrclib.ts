// Optional LRCLIB fallback for tracks whose own music plugin has no lyrics. LRCLIB returns
// synced LRC text plus (for some songs) a word-timed `lyricsfile`; both are handed to the parser.
import type { MusicItem } from "ntv-native";
import { fetchLimitedText } from "../lib/plugin-source";

export interface OnlineLyrics {
  rawLrc?: string | null;
  translation?: string | null;
  wordSync?: string | null;
  origin: "lrclib";
}

export interface LrclibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  lyricsfile?: string | null;
  hasWordSync?: boolean;
  [key: string]: unknown;
}

const LRCLIB_BASE = "https://lrclib.net/api";
const MAX_RESPONSE = 1024 * 1024;

function normalizeText(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/[\s\-_.,，。!！?？'"“”‘’()（）[\]【】《》<>]/g, "")
    .trim();
}

export function scoreLrclibRecord(target: MusicItem, record: LrclibRecord): number {
  const title = normalizeText(target.title);
  const name = normalizeText(record.trackName);
  if (!title || !name) return 0;
  let score = 0;
  if (title === name) score = 100;
  else if (name.includes(title) || title.includes(name)) score = 75;
  else return 0;

  const artist = normalizeText(target.artist);
  const recordArtist = normalizeText(record.artistName);
  const titleHasArtist = recordArtist.length > 0 && title.includes(recordArtist);
  if (artist && recordArtist) {
    if (artist === recordArtist) score += 20;
    else if (artist.includes(recordArtist) || recordArtist.includes(artist)) score += 10;
    // Video hosts/uploaders often become `artist` on Bilibili-style sources; accept them when the
    // real singer is named in the title, but reject an otherwise unrelated title that merely
    // contains a song name as a substring.
    else if (titleHasArtist) score += 10;
    else score -= 25;
  } else if (titleHasArtist) {
    score += 10;
  }
  const duration = Number(target.duration ?? 0);
  const recordDuration = Number(record.duration ?? 0);
  if (duration > 0 && recordDuration > 0) {
    const delta = Math.abs(duration - recordDuration);
    if (delta <= 5) score += 10;
    else if (delta <= 20) score += 3;
    else if (delta > 60) score -= 15;
  }
  if (record.syncedLyrics || record.lyricsfile) score += 5;
  if (record.hasWordSync) score += 3;
  return score;
}

function hasText(record: LrclibRecord): boolean {
  return Boolean(record.syncedLyrics?.trim() || record.plainLyrics?.trim() || record.lyricsfile?.trim());
}

function toOnline(record: LrclibRecord): OnlineLyrics | null {
  if (!hasText(record)) return null;
  return {
    rawLrc: record.syncedLyrics?.trim() ? record.syncedLyrics : (record.plainLyrics ?? null),
    translation: null,
    wordSync: record.hasWordSync && record.lyricsfile?.trim() ? record.lyricsfile : null,
    origin: "lrclib",
  };
}

function withTimeout(signal?: AbortSignal): { controller: AbortController; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9_000);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  return {
    controller,
    cleanup: () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    },
  };
}

async function requestJson(url: string, signal: AbortSignal): Promise<unknown> {
  const body = await fetchLimitedText(url, MAX_RESPONSE, signal);
  return JSON.parse(body) as unknown;
}

/** Extracts likely song titles from decorated video titles such as `【4K】晴天-周杰伦`. */
export function lyricTitleCandidates(title: string): string[] {
  const cleaned = title
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .trim();
  const out: string[] = [];
  const add = (value: string) => {
    const text = value.trim();
    if (text.length >= 2 && text.length <= 80 && !out.includes(text)) out.push(text);
  };
  add(cleaned);
  for (const match of cleaned.matchAll(/《([^》]+)》/g)) add(match[1]);
  const stripped = cleaned
    .replace(/【[^】]*】|\[[^\]]*\]|（[^）]*）|\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  add(stripped);
  for (const part of stripped.split(/[-—–|｜_/·]+/)) add(part);
  return out.slice(0, 5);
}

/** Looks up synced/word-synced lyrics on LRCLIB. Returns null on miss, network error or abort. */
export async function fetchLrclibLyrics(item: MusicItem, signal?: AbortSignal): Promise<OnlineLyrics | null> {
  const title = item.title.trim();
  if (!title) return null;
  const { controller, cleanup } = withTimeout(signal);
  try {
    const exact = new URLSearchParams({ track_name: title });
    if (item.artist?.trim()) exact.set("artist_name", item.artist.trim());
    if (item.album?.trim()) exact.set("album_name", item.album.trim());
    if (item.duration && item.duration > 0) exact.set("duration", String(Math.round(item.duration)));
    try {
      const record = (await requestJson(`${LRCLIB_BASE}/get?${exact.toString()}`, controller.signal)) as LrclibRecord;
      const converted = record && !record.instrumental ? toOnline(record) : null;
      if (converted) return converted;
    } catch {
      // /api/get answers 404 for many recordings; fall through to fuzzy search.
    }

    const candidates = lyricTitleCandidates(title);
    const batches = await Promise.all(
      candidates.map(async (candidate) => {
        const params = new URLSearchParams({ track_name: candidate });
        try {
          const payload = await requestJson(`${LRCLIB_BASE}/search?${params.toString()}`, controller.signal);
          return Array.isArray(payload) ? (payload as LrclibRecord[]) : [];
        } catch {
          return [] as LrclibRecord[];
        }
      }),
    );
    const seen = new Set<number>();
    const results: LrclibRecord[] = [];
    for (const batch of batches) {
      for (const record of batch) {
        if (!record || record.instrumental) continue;
        if (typeof record.id === "number") {
          if (seen.has(record.id)) continue;
          seen.add(record.id);
        }
        results.push(record);
      }
    }

    let best: { record: LrclibRecord; score: number } | null = null;
    for (const record of results) {
      const score = scoreLrclibRecord(item, record);
      if (score < 60) continue;
      if (!best || score > best.score) best = { record, score };
    }
    return best ? toOnline(best.record) : null;
  } catch {
    return null;
  } finally {
    cleanup();
  }
}
