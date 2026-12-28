import { expect, test } from "nsh/test";
import { canonicalTvBoxApi } from "./tvbox";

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
