import { expect, test } from "nsh/test";
import { matchKeywords, matchTargetFrom } from "./match";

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
