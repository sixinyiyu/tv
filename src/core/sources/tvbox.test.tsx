import { expect, test } from "nsh/test";
import {
  canonicalTvBoxApi,
  extractTvBoxConfig,
  parseTvBoxConfig,
  stripJsonComments,
  stripTrailingCommas,
} from "./tvbox";

test("TVBox JSONC comments and trailing commas are stripped outside strings", () => {
  const text = `\uFEFF// leading comment\n{
    // the URL contains // inside a string and must stay intact
    "api": "https://example.com/api.php/provide/vod/",
    /* block comment */
    "sites": [
      { "name": "甲", "type": 1, "api": "https://example.com/api.php/provide/vod/", },
    ],
  }`;
  const cleaned = stripTrailingCommas(stripJsonComments(text));
  const parsed = parseTvBoxConfig(text);
  expect(cleaned).toContain("https://example.com/api.php/provide/vod/");
  expect((parsed as { sites: { name: string }[] }).sites[0].name).toBe("甲");
});

test("TVBox extraction keeps type 0/1 MacCMS sites and skips spiders", () => {
  const result = extractTvBoxConfig({
    spider: "https://x/spider.jar",
    sites: [
      { key: "a", name: "索尼", type: 0, api: "https://suoniapi.com/api.php/provide/vod/at/xml/" },
      { key: "b", name: "量子", type: 1, api: " https://lzizy1.com/api.php/provide/vod/?ac=list " },
      { key: "c", name: "爬虫", type: 3, api: "csp_Douban" },
      { key: "d", name: "JS", type: 3, api: "./libs/js/drpy2.min.js" },
      { key: "e", name: "空接口", type: 1, api: "csp_NoHttp" },
    ],
  });
  expect(result.sites.length).toBe(2);
  expect(result.sites[0].name).toBe("索尼");
  expect(result.sites[0].type).toBe(0);
  expect(result.sites[1].api).toBe("https://lzizy1.com/api.php/provide/vod/?ac=list");
  expect(result.skipped).toBe(3);
  expect(result.total).toBe(5);
});

test("TVBox multi-store configs expose their store URLs", () => {
  const result = extractTvBoxConfig({
    urls: [
      { name: "一", url: "https://ztha.top/TVBox/thdjk.json" },
      { name: "二", url: " https://example.com/other.json " },
      "https://example.com/third.json",
    ],
  });
  expect(result.stores.length).toBe(3);
  expect(result.stores[0]).toBe("https://ztha.top/TVBox/thdjk.json");
});

test("TVBox canonical API mirrors MacCMS endpoint normalization", () => {
  expect(canonicalTvBoxApi("https://EXAMPLE.com/api.php/provide/vod/?ac=list")).toBe(
    "https://example.com/api.php/provide/vod/",
  );
  expect(canonicalTvBoxApi("https://example.com/api.php/provide/vod/at/xml/")).toBe(
    "https://example.com/api.php/provide/vod/",
  );
  expect(canonicalTvBoxApi("https://example.com/api.php/provide/vod/from/hym3u8")).toBe(
    "https://example.com/api.php/provide/vod/from/hym3u8/",
  );
  expect(canonicalTvBoxApi("http://example.com/api.php/provide/vod")).toBe(
    "http://example.com/api.php/provide/vod/",
  );
});
