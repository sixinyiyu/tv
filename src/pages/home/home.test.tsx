import { expect, test } from "nsh/test";
import type { Section } from "ntv-native";
import { sectionHasContent, sectionShowsSeeAll } from "../../core/plugins/section-content";
import { sectionKey, visibleSections } from "./logic";

const EMPTY: Section = {
  id: "row",
  title: "Row",
  subtitle: null,
  layout: "posters",
  builtin: null,
  list: null,
  ranked: false,
  columns: null,
  text: null,
  media: [],
  live: [],
  tiles: [],
  people: [],
  images: [],
  facts: [],
};

function make(layout: Section["layout"], patch: Partial<Section> = {}): Section {
  return { ...EMPTY, ...patch, layout };
}

test("a section without content for its layout is skipped", () => {
  expect(sectionHasContent(make("posters", { media: [{ id: "1", kind: "movie", title: "A" }] }))).toBe(true);
  expect(sectionHasContent(make("posters"))).toBe(false);
  expect(sectionHasContent(make("tiles", { tiles: [{ title: "动作", list: "action" }] }))).toBe(true);
  expect(sectionHasContent(make("facts", { facts: [{ label: "导演", value: "某人" }] }))).toBe(true);
  expect(sectionHasContent(make("text", { text: "简介" }))).toBe(true);
  expect(sectionHasContent(make("row3", { media: [{ id: "1", kind: "movie", title: "A" }] }))).toBe(true);
  expect(sectionHasContent(make("row3"))).toBe(false);
  expect(sectionHasContent(make("live", { live: [{ name: "CCTV-1", streams: [{ url: "https://e/live.m3u8", headers: {} }] }] }))).toBe(true);
  expect(sectionHasContent(make("live"))).toBe(false);
  expect(sectionHasContent(make("text", { text: "   " }))).toBe(false);

  const visible = visibleSections([
    make("posters"),
    make("hero", { id: "hero", media: [{ id: "1", kind: "movie", title: "A" }] }),
    make("text", { id: "note", text: "简介" }),
  ]);
  expect(visible.length).toBe(2);
  expect(visible[0].id).toBe("hero");
  expect(visible[1].id).toBe("note");
});

test("section keys keep rows distinct by layout and id", () => {
  expect(sectionKey(make("posters", { id: "hot" }))).toBe("posters:hot");
  expect(sectionKey(make("hero", { id: "hot" }))).toBe("hero:hot");
});

test("see all is hidden when inline content fits in one line", () => {
  const item = (id: string) => ({ id, kind: "movie" as const, title: id });
  const media = (count: number) => Array.from({ length: count }, (_, index) => item(`m${index}`));
  const row = (layout: Section["layout"], count: number) =>
    make(layout, { list: "subject:movie:demo", media: media(count) });

  expect(sectionShowsSeeAll(row("row4", 3))).toBe(false);
  expect(sectionShowsSeeAll(row("row4", 4))).toBe(false);
  expect(sectionShowsSeeAll(row("row4", 5))).toBe(true);
  expect(sectionShowsSeeAll(row("row3", 3))).toBe(false);
  expect(sectionShowsSeeAll(row("row3", 4))).toBe(true);
  expect(sectionShowsSeeAll(row("row2", 2))).toBe(false);
  expect(sectionShowsSeeAll(row("row2", 3))).toBe(true);
  expect(sectionShowsSeeAll(row("row1", 1))).toBe(false);
  expect(sectionShowsSeeAll(row("row1", 2))).toBe(true);
  expect(sectionShowsSeeAll(row("list", 1))).toBe(false);
  expect(sectionShowsSeeAll(row("list", 2))).toBe(false);
  expect(sectionShowsSeeAll(row("list", 4))).toBe(false);
  expect(sectionShowsSeeAll(row("posters", 1))).toBe(false);
  expect(sectionShowsSeeAll(row("posters", 2))).toBe(true);
  expect(sectionShowsSeeAll(make("row4", { media: media(5) }))).toBe(false);
  expect(sectionShowsSeeAll(make("row4", { list: "hot" }))).toBe(true);
});
