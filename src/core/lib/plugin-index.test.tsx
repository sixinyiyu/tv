import { expect, test } from "nsh/test";
import { INDEX_FORMAT, normalizeRepositoryUrl, parsePluginIndex } from "./plugin-index";

const REPO = "https://example.com/plugins/index.json";

test("repository addresses are normalized to index.json", () => {
  expect(normalizeRepositoryUrl("https://example.com/plugins")).toBe("https://example.com/plugins/index.json");
  expect(normalizeRepositoryUrl("https://example.com/plugins/")).toBe("https://example.com/plugins/index.json");
  expect(normalizeRepositoryUrl("https://example.com/plugins/index.json")).toBe("https://example.com/plugins/index.json");
  expect(normalizeRepositoryUrl("  https://example.com/custom.json#x  ")).toBe("https://example.com/custom.json");
  expect(normalizeRepositoryUrl("ftp://example.com/plugins")).toBe(null);
  expect(normalizeRepositoryUrl("not a url")).toBe(null);
  expect(normalizeRepositoryUrl("   ")).toBe(null);
});

test("an index lists its localized, resolvable entries and skips malformed ones", () => {
  const result = parsePluginIndex(
    {
      ntvPluginIndex: INDEX_FORMAT,
      name: "演示仓库",
      description: "一些插件",
      plugins: [
        {
          url: "a.js",
          name: "甲",
          "name:en": "Alpha",
          description: "描述",
          "description:en": "Described",
          provides: ["catalog", "source", "unknown"],
        },
        { url: "b.js", name: "B", provides: [] },
        { url: "https://cdn.example.com/c.js", name: "C", provides: ["theme"] },
        { name: "No URL", provides: ["catalog"] },
      ],
    },
    REPO,
    "en",
  );

  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.index.name).toBe("演示仓库");
  expect(result.index.plugins.length).toBe(2);
  expect(result.index.plugins[0].url).toBe("https://example.com/plugins/a.js");
  expect(result.index.plugins[0].name).toBe("Alpha");
  expect(result.index.plugins[0].description).toBe("Described");
  expect(result.index.plugins[0].provides).toEqual(["catalog", "source"]);
  expect(result.index.plugins[1].url).toBe("https://cdn.example.com/c.js");
  expect(result.index.plugins[1].name).toBe("C");
});

test("an index in another language or from another format is refused with the right reason", () => {
  const zh = parsePluginIndex(
    { ntvPluginIndex: INDEX_FORMAT, name: "n", plugins: [{ url: "a.js", name: "甲", provides: ["theme"] }] },
    REPO,
    "zh",
  );
  expect(zh.ok).toBe(true);
  if (zh.ok) expect(zh.index.plugins[0].name).toBe("甲");

  const cases: [unknown, string][] = [
    [{ ntvPluginIndex: INDEX_FORMAT + 1, name: "n", plugins: [] }, "too_new"],
    [{ ntvPluginIndex: INDEX_FORMAT - 1, name: "n", plugins: [] }, "too_old"],
    [{ name: "n", plugins: [] }, "too_old"],
    [[], "too_old"],
    [{ ntvPluginIndex: INDEX_FORMAT, plugins: [] }, "no_name"],
    [{ ntvPluginIndex: INDEX_FORMAT, name: "n" }, "no_plugins"],
  ];
  for (const [raw, error] of cases) {
    const result = parsePluginIndex(raw, REPO, "en");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe(error);
  }
});
