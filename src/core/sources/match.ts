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
}

/** Maximum number of keywords passed to the native best-effort source search. */
export const MAX_MATCH_KEYWORDS = 4;

/** Extracts scoring hints from an already-loaded catalog detail. */
export function matchHintsFromDetail(detail: MediaDetail): MatchHints {
  return {
    originalTitle: detail.media.originalTitle ?? null,
    aliases: detail.aliases ?? [],
    year: detail.media.year ?? null,
    kind: detail.media.kind,
    ids: detail.ids ?? {},
    people: [...(detail.directors ?? []), ...(detail.cast ?? [])].map((person) => person.name).filter(Boolean),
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

/** Ordered, unique search keywords: primary title first, then original title and aliases. */
export function matchKeywords(target: MatchTarget): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const raw = [target.title, target.originalTitle ?? "", ...(target.aliases ?? [])];
  for (const value of raw) {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length === MAX_MATCH_KEYWORDS) break;
  }
  return out;
}
