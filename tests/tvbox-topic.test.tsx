import { expect, open, test } from "nsh/test";

const CONFIG_URL = "https://tvbox.example.com/m.json";
const LIVE_URL = "https://tvbox.example.com/tvlive.m3u";

test("TVBox import keeps lives in the topic and loads the playlist lazily", async () => {
  const calls: string[] = [];
  const network = {
    [`GET ${CONFIG_URL}`]: () => {
      calls.push("config");
      return {
        body: {
          sites: [{ name: "示例站", type: 1, api: "https://vod.example.com/api.php/provide/vod/" }],
          lives: [{ name: "演示直播", type: 0, url: "./tvlive.m3u" }],
        },
      };
    },
    [`GET ${LIVE_URL}`]: () => {
      calls.push("live");
      return {
        headers: { "content-type": "text/plain; charset=utf-8" },
        body: '#EXTM3U\n#EXTINF:-1 group-title="央视",CCTV-1\nhttp://stream.example.com/cctv1.m3u8\n',
      };
    },
  };

  const app = await open("../App.tsx", { locale: "zh-CN", network, width: 1200, height: 900 });
  await app.waitFor("首页");
  await app.press("role:tab[设置]");
  await app.waitFor("设置");
  await app.press("播放源");
  await app.waitFor("导入 TVBox 配置");
  await app.type("text:TVBox 配置地址", CONFIG_URL);
  await app.press("导入");

  // Import opens the TVBox topic; live playlist must not have been fetched yet.
  await app.waitFor("演示直播");
  expect(calls.filter((item) => item === "config").length).toBe(1);
  expect(calls.filter((item) => item === "live").length).toBe(0);
  const topics = JSON.parse(app.storage()["ntv.tvbox-topics.v1"] ?? "[]");
  expect(topics.length).toBe(1);
  expect(topics[0].hasLive).toBe(true);
  expect(topics[0].lives.length).toBe(1);
  expect(topics[0].lives[0].url).toBe(LIVE_URL);
  expect(app.storage()["ntv.live-sources.v1"]).toBeUndefined();

  await app.press("演示直播");
  await app.waitFor("CCTV-1");
  expect(calls.filter((item) => item === "live").length).toBe(1);
});

test("TVBox topic without lives hides the live channel", async () => {
  const configUrl = "https://tvbox.example.com/sites-only.json";
  const network = {
    [`GET ${configUrl}`]: {
      body: {
        sites: [{ name: "只有点播站", type: 1, api: "https://vod.example.com/api.php/provide/vod/" }],
      },
    },
  };
  const app = await open("../App.tsx", { locale: "zh-CN", network, width: 1200, height: 900 });
  await app.waitFor("首页");
  await app.press("role:tab[设置]");
  await app.waitFor("设置");
  await app.press("播放源");
  await app.waitFor("导入 TVBox 配置");
  await app.type("text:TVBox 配置地址", configUrl);
  await app.press("导入");
  await app.waitFor("只有点播站");
  expect(app.shows("点播站点")).toBe(true);
  expect(app.shows("直播")).toBe(false);
});
