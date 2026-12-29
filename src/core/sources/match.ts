// Matching target construction for playback-source search. Native Rust scores candidates against
// this target and returns only the single best accepted item per source.
import type { MediaDetail, MatchTarget } from "ntv-native";

export type { MatchTarget };

/** Compact metadata carried from a catalog detail page into the episode picker. */
export interface MatchHints {
  originalTitle?: string | null;
  aliases?: string[];
  year?: string | null;
  kind?: "movie" | "tv";
  ids?: Record<string, string>;
  people?: string[];
  /** Expected episode count for the requested title/season, used to reject mismatched sources. */
  episodeCount?: number | null;
}

/** Maximum number of keywords passed to the native best-effort source search. */
export const MAX_MATCH_KEYWORDS = 4;

/** Keep in sync with `MIN_MATCH_SCORE` in `ext/ntv-native/src/application/source.rs`. */
export const MIN_MATCH_SCORE = 80;

function chineseNumber(text: string): number | null {
  const digits: Record<string, number> = {
    零: 0,
    〇: 0,
    一: 1,
    二: 2,
    两: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
  };
  let total = 0;
  let current = 0;
  for (const ch of text) {
    if (ch in digits) {
      current = current * 10 + digits[ch]!;
    } else if (ch === "十") {
      total += (current || 1) * 10;
      current = 0;
    } else if (ch === "百") {
      total += (current || 1) * 100;
      current = 0;
    } else {
      return null;
    }
  }
  return total + current;
}

/** Extracts an explicit season/part number from a catalog title, or null when it has none. */
export function titleSeasonNumber(title: string): number | null {
  const zh = /第\s*([0-9一二三四五六七八九十百零〇两]+)\s*[季部辑]/u.exec(title);
  if (zh?.[1]) {
    const raw = zh[1];
    const value = /^\d+$/.test(raw) ? Number(raw) : chineseNumber(raw);
    if (value && value > 0) return value;
  }
  const en = /\b(?:season|series)\s*(\d+)\b/iu.exec(title);
  if (en?.[1]) {
    const value = Number(en[1]);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return null;
}

/** Extracts scoring hints from an already-loaded catalog detail. */
export function matchHintsFromDetail(detail: MediaDetail): MatchHints {
  const season = titleSeasonNumber(detail.media.title);
  const seasonCount = season ? detail.seasons?.find((entry) => entry.number === season)?.episodeCount ?? null : null;
  return {
    originalTitle: detail.media.originalTitle ?? null,
    aliases: detail.aliases ?? [],
    year: detail.media.year ?? null,
    kind: detail.media.kind,
    ids: detail.ids ?? {},
    people: [...(detail.directors ?? []), ...(detail.cast ?? [])].map((person) => person.name).filter(Boolean),
    episodeCount: seasonCount ?? detail.episodeCount ?? null,
  };
}

export function matchTargetFrom(title: string, hints?: MatchHints | null): MatchTarget {
  return {
    title,
    originalTitle: hints?.originalTitle ?? null,
    aliases: hints?.aliases ?? [],
    year: hints?.year ?? null,
    kind: hints?.kind,
    ids: hints?.ids ?? {},
    people: hints?.people ?? [],
  };
}

/** Drops a trailing season/part/year annotation when the title contains one. */
export function baseMatchTitle(title: string): string {
  const trimmed = title.trim();
  const stripped = trimmed
    .replace(/\s*第\s*[0-9一二三四五六七八九十百零〇两]+\s*[季部辑]\s*$/u, "")
    .replace(/\s+(?:season|series)\s*\d+\s*$/iu, "")
    .replace(/\s+(?:19|20)\d{2}\s*$/u, "")
    .trim();
  return stripped.length > 0 ? stripped : trimmed;
}

/** Ordered, unique search keywords: primary title first, then original title and aliases. */
export function matchKeywords(target: MatchTarget): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const base = baseMatchTitle(target.title);
  // A season-qualified title (“地球脉动 第一季”) often finds nothing on sites that store the bare
  // show name, so search the base title first; native scoring still distinguishes seasons.
  const raw = [base !== target.title.trim() ? base : "", target.title, target.originalTitle ?? "", ...(target.aliases ?? [])];
  for (const value of raw) {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length === MAX_MATCH_KEYWORDS) break;
  }
  return out;
}
