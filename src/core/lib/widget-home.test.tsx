import { expect, test } from "nsh/test";
import { WIDGET_LAYOUTS, mapWidgetHome } from "./widget-home";

const SAMPLE = {
  subjects: [
    {
      id: 9966, title: "推荐", showTitle: "true", widgetType: "100",
      widgets: [
        { id: 13, widgetType: "1081", name: "诛仙", desc: "诛仙是张小凡的故事", cover: "https://img/1.jpg" },
        { id: 14, widgetType: "1081", name: "花木兰", desc: "花木兰是花木兰的故事", cover: "https://img/2.jpg" },
      ],
    },
    {
      id: 9966, title: "24小时随心看", showTitle: "true", widgetType: 105,
      widgets: [
        { id: 13, widgetType: "1081", name: "回忆杀专区", desc: "每逢佳节必重播", cover: "https://img/3.jpg" },
        { id: 13, widgetType: "1081", name: "欢乐剧场", desc: "一家人在一起最开心", cover: "https://img/4.jpg" },
        { id: 13, widgetType: "1081", name: "乡村剧场", desc: "有笑有泪有看头", cover: "https://img/5.jpg" },
      ],
    },
    {
      id: 9966, title: "xxx", showTitle: "false", widgetType: 1088,
      widgets: [
        { id: 13, widgetType: "1", name: "小众好剧", desc: "每逢佳节必重播", cover: "" },
        { id: 13, widgetType: "1", name: "欧美爆款", desc: "每逢佳节必重播", cover: "" },
        { id: 13, widgetType: "1", name: "港台经典", desc: "每逢佳节必重播", cover: "https://img/6.jpg" },
      ],
    },
    {
      title: "正在热映!", showTitle: "true", widgetType: "1081",
      widgets: [
        { id: 13, widgetType: "1081", name: "大闹天宫", desc: "大闹天宫是孙悟空的故事", cover: "https://img/7.jpg" },
        { id: 13, widgetType: "1081", name: "火影", desc: "大闹天宫是孙悟空的故事", cover: "https://img/8.jpg" },
      ],
    },
  ],
};

test("maps subject widget types to host layouts", () => {
  const sections = mapWidgetHome(SAMPLE);
  expect(sections.map((s) => s.layout)).toEqual(["hero", "backdrops", "tiles", "posters"]);
  expect(WIDGET_LAYOUTS["100"]).toBe("hero");
  expect(sections[0].title).toBe("推荐");
  expect(sections[0].media.length).toBe(2);
  expect(sections[0].media[0].title).toBe("诛仙");
  expect(sections[0].media[0].overview).toBe("诛仙是张小凡的故事");
  expect(sections[0].media[0].poster).toBe("https://img/1.jpg");
  expect(sections[1].media.map((m) => m.title)).toEqual(["回忆杀专区", "欢乐剧场", "乡村剧场"]);
  expect(new Set(sections[3].media.map((m) => m.id)).size).toBe(2);
});

test("showTitle false hides the title and 1088 becomes tiles", () => {
  const sections = mapWidgetHome(SAMPLE);
  expect(sections[2].layout).toBe("tiles");
  expect(sections[2].title).toBe("");
  expect(sections[2].tiles.map((t) => t.title)).toEqual(["小众好剧", "欧美爆款", "港台经典"]);
  expect(sections[2].tiles[0].icon).toBe("grid");
});

test("unknown widget types fall back by cover presence", () => {
  const sections = mapWidgetHome({
    subjects: [
      { title: "未知-有图", widgetType: "9999", widgets: [{ name: "A", cover: "https://img/a.jpg" }] },
      { title: "未知-无图", widgetType: "9998", widgets: [{ name: "B", cover: "" }] },
    ],
  });
  expect(sections[0].layout).toBe("posters");
  expect(sections[1].layout).toBe("tiles");
});

test("invalid payloads are ignored", () => {
  expect(mapWidgetHome(null).length).toBe(0);
  expect(mapWidgetHome({ subjects: "bad" }).length).toBe(0);
  expect(mapWidgetHome({ subjects: [{ title: "空", widgetType: "1081", widgets: [] }] }).length).toBe(0);
});
