import { expect, open, test } from "nsh/test";

const INDEX_URL = "https://music.example.com/index.json";
const PLUGIN_URL = "https://music.example.com/demo-music.js";

const PLUGIN_SOURCE = [
  "// ==NTVPlugin==",
  "// @id demo-music",
  "// @name 演示音乐",
  "// @name:en Demo Music",
  "// @version 1",
  "// @api 2",
  "// @provides music",
  "// @description 最小演示音乐插件",
  "// ==/NTVPlugin==",
  "export const music = {",
  "  search(keyword) {",
  "    if (!keyword) return { items: [], hasMore: false };",
  "    return { items: [{",
  "      id: 'track-1',",
  "      title: '晴天',",
  "      artist: '周杰伦',",
  "      album: '叶惠美',",
  "      duration: 269,",
  "      artwork: 'https://music.example.com/cover.jpg',",
  "      extra: { cid: 1 },",
  "    }], hasMore: false };",
  "  },",
  "  getMediaSource(item, quality) {",
  "    return { url: 'https://music.example.com/' + quality + '.mp3', headers: {} };",
  "  },",
  "  getLyric() {",
  "    return { rawLrc: '[00:10.00]故事的小黄花\\n[00:12.00]从出生那年就飘着' };",
  "  },",
  "};",
].join("\n");

const NETWORK = {
  [`GET ${INDEX_URL}`]: {
    body: {
      ntvPluginIndex: 2,
      name: "演示音乐仓库",
      plugins: [
        {
          url: "demo-music.js",
          name: "演示音乐",
          description: "最小演示音乐插件",
          provides: ["music"],
        },
      ],
    },
  },
  [`GET ${PLUGIN_URL}`]: { body: PLUGIN_SOURCE },
};

test("a music plugin can be installed, added as a source and played with lyrics", async () => {
  const app = await open("../App.tsx", { locale: "zh-CN", network: NETWORK, width: 1200, height: 1800 });
  await app.waitFor("首页");
  await app.press("role:tab[插件]");
  await app.waitFor("插件仓库");

  await app.type("text:插件仓库地址（index.json）", INDEX_URL);
  await app.press("添加仓库");
  await app.waitFor("演示音乐仓库");
  app.onDialog((dialog) => dialog.buttons[dialog.buttons.length - 1] ?? null);
  await app.press("下载并添加");
  await app.waitFor("已安装");

  await app.press("role:tab[音乐]");
  await app.waitFor("还没有添加音乐源");
  await app.press("role:button[音乐源设置] >> nth=0");
  await app.waitFor("已配置 0 个音乐源");
  await app.press("role:button[演示音乐]");
  await app.press("测试");
  await app.waitFor("连接成功：搜索“周杰伦”返回 1 首歌曲");
  await app.press("保存");
  await app.waitFor("已添加音乐源「演示音乐」");
  await app.press("role:button[打开音乐] >> nth=0");

  await app.waitFor("在全部音乐源中搜索");
  await app.type("text:搜索歌曲、歌手或专辑", "晴天");
  await app.press("role:button[搜索] >> nth=0");
  await app.waitFor("晴天");
  await app.press("role:button[播放] >> nth=0");

  await app.waitFor("正在播放");
  await app.waitFor("故事的小黄花");
  expect(app.shows("标准")).toBe(true);
  expect(app.shows("顺序播放")).toBe(true);

  await app.press("role:button[全屏]");
  await app.waitFor("退出全屏");
  expect(app.shows("故事的小黄花")).toBe(true);
  await app.press("role:button[退出全屏] >> nth=0");
  await app.waitFor("正在播放");

  await app.press("role:button[标准]");
  await app.waitFor("高品质");

  await app.press("role:button[顺序播放]");
  await app.waitFor("单曲循环");
  await app.press("role:button[单曲循环]");
  await app.waitFor("随机播放");

  await app.press("role:button[播放列表]");
  await app.waitFor("1 首");
  expect(app.shows("晴天")).toBe(true);
});
