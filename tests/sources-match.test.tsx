import { Sources } from "ntv-native";
import { expect, test } from "nsh/test";

function plugin(body: string): { source: string; config: Record<string, string>; language: string } {
  return {
    source: [
      "// ==NTVPlugin==",
      "// @id demo-source",
      "// @name 示例源",
      "// @version 1",
      "// @api 2",
      "// @provides source",
      "// ==/NTVPlugin==",
      body,
    ].join("\n"),
    config: {},
    language: "zh-CN",
  };
}

const target = {
  title: "片7",
  originalTitle: null,
  aliases: [],
  year: "2020",
  kind: "movie" as const,
  ids: {},
  people: [],
};

test("native best-effort matching falls back to the next keyword and omits misses", async () => {
  const hit = plugin(
    "export const source = { search(keyword) { if (keyword === '报错') throw new Error('boom'); if (keyword === '空') return { items: [] }; return { items: [{ id: '7', title: '片7', year: 2020 }] }; } };",
  );
  const miss = plugin(
    "export const source = { search(keyword) { if (keyword === '报错') throw new Error('boom'); return { items: [] }; } };",
  );
  const results = await Sources.tryEffortMatchSources([hit, miss], ["报错", "空", "别名"], target, 1);
  expect(results.length).toBe(1);
  expect(results[0]!.sourceIndex).toBe(0);
  expect(results[0]!.keyword).toBe("别名");
  expect(results[0]!.item.id).toBe("7");
  expect(results[0]!.score).toBeGreaterThan(0);
});

test("native matching returns only the single best item from each source page", async () => {
  const search = plugin(
    `export const source = { search() { return { items: [
      { id: "noise", title: "无关作品", year: 2020 },
      { id: "best", title: "片7", year: 2020, kind: "movie" },
      { id: "near", title: "片7", year: 2021, kind: "movie" },
    ] }; } };`,
  );
  const results = await Sources.tryEffortMatchSources([search], ["片7"], target, 1);
  expect(results.length).toBe(1);
  expect(results[0]!.item.id).toBe("best");
  expect("items" in results[0]!).toBe(false);
});
