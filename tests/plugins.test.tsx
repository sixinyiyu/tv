import { expect, open, test } from "nsh/test";

const INDEX_URL = "https://plugins.example.com/index.json";
const PLUGIN_URL = "https://plugins.example.com/demo.js";

const PLUGIN_SOURCE = [
  "// ==NTVPlugin==",
  "// @id demo-catalog",
  "// @name 演示媒体库",
  "// @name:en Demo Catalog",
  "// @version 1",
  "// @api 2",
  "// @provides catalog",
  "// @description 最小演示插件",
  "// ==/NTVPlugin==",
  "export const catalog = {",
  "  home() {",
  "    return [",
  "      { id: 'hot', title: '热门演示', layout: 'posters', list: 'hot', items: [{ id: 'hot/1', kind: 'movie', title: '演示电影' }, { id: 'hot/2', kind: 'movie', title: '热门新片' }] },",
  "      { id: 'entries', title: '入口', layout: 'tiles', items: [{ title: '专题演示', icon: 'sparkles', page: 'topic:demo' }] },",
  "    ];",
  "  },",
  "  channels() { return [{ id: 'tv', title: '电视剧', icon: 'tv', order: 10, list: 'tv_hot' }]; },",
  "  page(id) {",
  "    if (id !== 'topic:demo') return null;",
  "    return { id, template: 'topic', title: '专题演示', description: '专题说明', sections: [{ id: 'list', title: '策展片单', layout: 'posters', list: 'hot', items: [{ id: 'hot/1', kind: 'movie', title: '专题电影' }] }] };",
  "  },",
  "  list() { return { items: [{ id: 'hot/1', kind: 'movie', title: '演示电影' }], hasMore: false }; },",
  "  detail() { return null; },",
  "  search() { return { items: [], hasMore: false }; },",
  "};",
].join("\n");

const NETWORK = {
  [`GET ${INDEX_URL}`]: {
    body: {
      ntvPluginIndex: 2,
      name: "演示仓库",
      plugins: [{ url: "demo.js", name: "演示媒体库", description: "最小演示插件", provides: ["catalog"] }],
    },
  },
  [`GET ${PLUGIN_URL}`]: { body: PLUGIN_SOURCE },
};

test("a plugin installed from a repository feeds the home page", async () => {
  const app = await open("../App.tsx", { locale: "zh-CN", network: NETWORK, width: 1200, height: 2800 });
  await app.waitFor("首页");
  await app.press("role:tab[插件]");
  await app.waitFor("插件仓库");

  await app.type("text:插件仓库地址（index.json）", INDEX_URL);
  await app.press("添加仓库");
  await app.waitFor("演示仓库");
  await app.waitFor("下载并添加");

  app.onDialog((dialog) => dialog.buttons[dialog.buttons.length - 1] ?? null);
  await app.press("下载并添加");
  await app.waitFor("已安装");
  expect(app.texts()).toContain("演示媒体库");

  // Make it the home source, then check the dynamic section rendered from the plugin.
  await app.press("将演示媒体库设为首页来源");
  await app.press("role:tab[首页]");
  await app.waitFor("热门演示");
  expect(app.texts()).toContain("演示电影");

  // A content channel calls Catalog.list on the same plugin.
  await app.press("电视剧");
  await app.waitFor("演示电影");

  // Pressing a poster opens the media detail page (the demo plugin returns null → not-found state).
  await app.press("演示电影");
  await app.waitFor("没有找到这部影视的资料");
  await app.press("返回 >> nth=0");
  await app.waitFor("电视剧");

  // A tile with `page` opens the declarative Catalog.page() template.
  await app.press("首页");
  await app.waitFor("热门演示");
  await app.press("专题演示");
  await app.waitFor("专题说明");
  expect(app.texts()).toContain("专题电影");
  await app.press("返回 >> nth=0");
  await app.waitFor("热门演示");

  // "See all" opens the plugin's list page through Catalog.list.
  await app.waitFor("热门演示");
  await app.press("查看全部");
  await app.waitFor("演示电影");
  expect(app.dialogs().length).toBeGreaterThan(0);
});
