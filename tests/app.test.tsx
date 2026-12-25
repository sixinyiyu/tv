import { expect, open, test } from "nsh/test";

test("skeleton app renders the home shell", async () => {
  const app = await open("../App.tsx", { locale: "zh-CN" });
  await app.waitFor("首页");
  expect(app.count("role:tab")).toBe(4);
  expect(app.shows("直播")).toBe(true);
});

test("live tab shows the add-live-source empty state", async () => {
  const app = await open("../App.tsx", { locale: "zh-CN" });
  await app.waitFor("首页");
  await app.press("role:tab[直播]");
  await app.waitFor("暂无直播源");
  expect(app.shows("添加直播源")).toBe(true);
});

test("desktop window has a draggable title bar", async () => {
  const app = await open("../App.tsx", { locale: "zh-CN", platform: "windows", width: 1280, height: 800 });
  await app.waitFor("id:desktop-title-bar");
  expect(app.count("id:desktop-title-bar")).toBe(1);
  expect(app.shows("首页")).toBe(true);
});

test("TV mode shows the remote-friendly top navigation", async () => {
  const app = await open("../App.tsx", {
    locale: "zh-CN",
    storage: { "ntv.tv-mode.v1": '"on"' },
  });
  await app.waitFor("LeTV");
  expect(app.count("role:button[首页]")).toBe(1);
  expect(app.count("role:button[插件]")).toBe(1);
  await app.press("role:button[插件]");
  await app.waitFor("插件仓库");
});

test("TV top navigation opens settings and the home/channels page", async () => {
  const app = await open("../App.tsx", {
    locale: "zh-CN",
    storage: { "ntv.tv-mode.v1": '"on"' },
    width: 1920,
    height: 1080,
  });
  await app.waitFor("LeTV");
  await app.press("我的");
  await app.waitFor("设置");
  await app.press("首页与频道 >> nth=0");
  await app.waitFor("频道管理");
  expect(app.shows("布局预览")).toBe(true);
});

test("TV top navigation opens search, history and sources pages", async () => {
  const app = await open("../App.tsx", {
    locale: "zh-CN",
    storage: { "ntv.tv-mode.v1": '"on"' },
    width: 1920,
    height: 1080,
  });
  await app.waitFor("LeTV");
  await app.press("role:button[搜索] >> nth=0");
  await app.waitFor("输入关键词开始搜索");
  await app.press("返回");
  await app.waitFor("LeTV");
  await app.press("role:button[观看历史] >> nth=0");
  await app.waitFor("还没有观看记录");
  await app.press("返回");
  await app.waitFor("LeTV");
  await app.press("我的");
  await app.waitFor("设置");
  await app.press("播放源 >> nth=0");
  await app.waitFor("还没有播放源");
  expect(app.shows("添加播放源")).toBe(true);
});
