import { expect, test } from "nsh/test";
import { compatibleEpisodeCount, episodeCountFits, reconcileEpisodeMatches, selectConsensusCounts } from "./reconcile";

function match(...lineCounts: number[]) {
  return {
    id: lineCounts.join("-"),
    lines: lineCounts.map((count) => ({ episodes: Array.from({ length: count }, (_, index) => index) })),
  };
}

test("expected episode count rejects a wildly different source", () => {
  expect(episodeCountFits(8, 8)).toBe(true);
  expect(episodeCountFits(12, 8)).toBe(true);
  expect(episodeCountFits(1000, 8)).toBe(false);
  expect(episodeCountFits(2, 8)).toBe(false);
  expect(episodeCountFits(1, 1)).toBe(true);
  expect(episodeCountFits(2, 1)).toBe(true);
});

test("consensus drops a lone 1000-episode outlier when other sources agree", () => {
  const consensus = selectConsensusCounts([8, 8, 1000]);
  expect(consensus.accepted).toEqual([true, true, false]);
  expect(consensus.center).toBe(8);
  expect(compatibleEpisodeCount(8, 1000)).toBe(false);
  expect(compatibleEpisodeCount(8, 12)).toBe(true);
});

test("reconcile keeps plausible sources and hides mismatched ones", () => {
  const result = reconcileEpisodeMatches([match(8), match(8), match(1000)], null);
  expect(result.matches.map((entry) => entry.id)).toEqual(["8", "8"]);
  expect(result.hidden).toBe(1);

  const byExpected = reconcileEpisodeMatches([match(8), match(1000)], 8);
  expect(byExpected.matches.map((entry) => entry.id)).toEqual(["8"]);
  expect(byExpected.hidden).toBe(1);
});

test("reconcile drops only implausible lines from a kept source", () => {
  const result = reconcileEpisodeMatches([match(8, 1000), match(8)], null);
  expect(result.matches.length).toBe(2);
  expect(result.matches[0]?.lines.length).toBe(1);
  expect(result.matches[0]?.lines[0]?.episodes.length).toBe(8);
});

test("one source with many outlier lines cannot outvote the other sources", () => {
  const result = reconcileEpisodeMatches([match(1000, 1000), match(8), match(8)], null);
  expect(result.matches.map((entry) => entry.id)).toEqual(["8", "8"]);
  expect(result.hidden).toBe(1);
});

test("a single source is never filtered without an expected count", () => {
  const result = reconcileEpisodeMatches([match(1000)], null);
  expect(result.matches.length).toBe(1);
  expect(result.hidden).toBe(0);
});
