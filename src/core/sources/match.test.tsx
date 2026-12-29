import { expect, test } from "nsh/test";
import { matchHintsFromDetail, matchKeywords, matchTargetFrom, titleSeasonNumber } from "./match";

test("match keywords keep title first, deduplicate, and cap the list", () => {
  const keywords = matchKeywords({
    title: "片",
    originalTitle: "原名",
    aliases: ["片", "别名", "第三", "第四", "第五"],
    year: null,
    kind: null,
    ids: {},
    people: [],
  });
  expect(keywords).toEqual(["片", "原名", "别名", "第三"]);
});

test("match targets fill empty hints with stable defaults", () => {
  expect(matchTargetFrom("片")).toEqual({
    title: "片",
    originalTitle: null,
    aliases: [],
    year: null,
    kind: undefined,
    ids: {},
    people: [],
  });
});

test("season-qualified titles search their base title first", () => {
  expect(
    matchKeywords({
      title: "地球脉动 第一季",
      originalTitle: "Planet Earth",
      aliases: [],
      year: "2006",
      kind: "tv",
      ids: {},
      people: [],
    }),
  ).toEqual(["地球脉动", "地球脉动 第一季", "Planet Earth"]);
  expect(
    matchKeywords({
      title: "地球脉动 第一季",
      originalTitle: null,
      aliases: [],
      year: null,
      kind: null,
      ids: {},
      people: [],
    }),
  ).toEqual(["地球脉动", "地球脉动 第一季"]);
});

test("season number is read from Chinese and English titles", () => {
  expect(titleSeasonNumber("地球脉动 第三季")).toBe(3);
  expect(titleSeasonNumber("地球脉动 第12季")).toBe(12);
  expect(titleSeasonNumber("Planet Earth Season 2")).toBe(2);
  expect(titleSeasonNumber("流浪地球2")).toBe(null);
});

test("detail hints use the matching season's episode count", () => {
  const hints = matchHintsFromDetail({
    media: { id: "m", kind: "tv", title: "地球脉动 第三季" },
    genres: [],
    countries: [],
    episodeCount: 24,
    directors: [],
    cast: [],
    backdrops: [],
    aliases: [],
    ids: {},
    seasons: [
      { number: 1, episodeCount: 11 },
      { number: 3, episodeCount: 8 },
    ],
    sections: [],
  });
  expect(hints.episodeCount).toBe(8);
});
