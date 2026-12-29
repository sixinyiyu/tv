// Post-detail sanity checks for matched playback sources: reject sources whose episode count is
// wildly incompatible with the catalog's expected count or with the consensus of other sources.

export interface CountedLine {
  episodes: readonly unknown[];
}

export interface CountedMatch {
  lines: readonly CountedLine[];
}

export interface ReconciledMatches<T> {
  matches: T[];
  /** Sources (or source matches) whose lines were all rejected as implausible. */
  hidden: number;
}

/** Two episode counts are in the same rough cluster (movie parts / split episodes are tolerated). */
export function compatibleEpisodeCount(left: number, right: number): boolean {
  const min = Math.min(left, right);
  const max = Math.max(left, right);
  return max <= min * 2 + 5;
}

/** Whether a source line's episode count fits the expected count or consensus center. */
export function episodeCountFits(
  count: number,
  expected: number | null,
  center: number | null = null,
): boolean {
  if (!Number.isFinite(count) || count <= 0) return false;
  if (expected !== null && expected > 0) {
    if (expected <= 2) return count <= expected + 2;
    const lower = Math.max(1, Math.floor(expected * 0.5));
    const upper = Math.max(expected + 10, Math.ceil(expected * 2.5));
    return count >= lower && count <= upper;
  }
  if (center !== null && center > 0) return compatibleEpisodeCount(count, center);
  return true;
}

function median(values: number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!;
}

/**
 * Picks the largest compatible episode-count cluster. With no cluster of at least two sources the
 * counts are left alone (one source alone cannot be called an outlier).
 */
export function selectConsensusCounts(counts: readonly number[]): { accepted: boolean[]; center: number | null } {
  if (counts.length === 0) return { accepted: [], center: null };
  if (counts.length === 1) {
    const only = counts[0]!;
    return { accepted: [true], center: only > 0 ? only : null };
  }
  const supports = counts.map((candidate) => counts.filter((other) => compatibleEpisodeCount(candidate, other)).length);
  const maxSupport = Math.max(...supports);
  if (maxSupport < 2) return { accepted: counts.map(() => true), center: null };
  const accepted = supports.map((support) => support >= 2);
  const kept = counts.filter((_, index) => accepted[index]);
  return { accepted, center: median(kept) };
}

/**
 * Finds the episode count supported by the most sources (each source gets one vote even when it
 * has many lines, so a single source with dozens of lines cannot outvote the others).
 */
function consensusCenter(matches: readonly CountedMatch[]): number | null {
  const candidates = [...new Set(matches.flatMap((match) => match.lines.map((line) => line.episodes.length)).filter((count) => count > 0))];
  if (candidates.length === 0) return null;
  let bestSupport = 0;
  let best: number[] = [];
  for (const candidate of candidates) {
    const support = matches.filter((match) =>
      match.lines.some((line) => compatibleEpisodeCount(line.episodes.length, candidate)),
    ).length;
    if (support > bestSupport) {
      bestSupport = support;
      best = [candidate];
    } else if (support === bestSupport) {
      best.push(candidate);
    }
  }
  if (bestSupport < 2) return null;
  return median(best);
}

/**
 * Filters individual lines (and drops sources left with no plausible line) using the catalog's
 * expected episode count first, or the source-consensus episode count when it is unknown.
 */
export function reconcileEpisodeMatches<T extends CountedMatch>(
  matches: readonly T[],
  expected: number | null,
): ReconciledMatches<T> {
  if (matches.length === 0) return { matches: [], hidden: 0 };
  const hasExpected = expected !== null && expected > 0;
  const center = hasExpected ? expected : consensusCenter(matches);
  const kept: T[] = [];
  let hidden = 0;
  for (const match of matches) {
    const lines = match.lines.filter((line) =>
      hasExpected
        ? episodeCountFits(line.episodes.length, expected)
        : center === null || episodeCountFits(line.episodes.length, null, center),
    );
    if (lines.length === 0) {
      hidden++;
      continue;
    }
    kept.push({ ...match, lines });
  }
  return { matches: kept, hidden };
}
