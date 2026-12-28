// Adapter for the app's fixed "widget home" API (`{ subjects: [{ title, showTitle, widgetType, widgets }] }`)
// to the host's internal `Section[]` model. Each `widgetType` maps to one host layout; unknown types fall back
// by inspecting whether the widgets carry cover images. Like the Android app's widget adapter, the network
// contract stays fixed while the renderer only understands `Section` / `Media` / `Tile`.
import type { Media, Section, Tile } from "ntv-native";

export interface WidgetItem {
  id?: string | number | null;
  widgetType?: string | number | null;
  name?: string | null;
  desc?: string | null;
  cover?: string | null;
}

export interface WidgetSubject {
  id?: string | number | null;
  title?: string | null;
  /** The API sends "true"/"false" as strings (a real boolean is accepted too). */
  showTitle?: boolean | string | null;
  widgetType?: string | number | null;
  widgets?: WidgetItem[] | null;
  list?: string | null;
}

export interface WidgetHomeResponse {
  subjects?: WidgetSubject[] | null;
}

/** The layouts this adapter can emit for a subject. */
export type WidgetLayout = "hero" | "backdrops" | "posters" | "tiles";

/** The fixed subject widgetType → host layout table. Unknown/new types fall back by cover presence. */
export const WIDGET_LAYOUTS: Readonly<Record<string, WidgetLayout>> = {
  "100": "hero",
  "105": "backdrops",
  "1081": "posters",
  "1088": "tiles",
};

export interface WidgetHomeOptions {
  /** Overrides for known or newly added widget types. */
  layoutOverrides?: Readonly<Record<string, WidgetLayout>>;
  /** Default `kind` for media entries (the widget API has no movie/tv flag). */
  kind?: Media["kind"];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeType(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string") return value.trim();
  return "";
}

function parseShowTitle(value: unknown): boolean {
  if (value === false || value === 0) return false;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized !== "false" && normalized !== "0";
  }
  return true;
}

function hasCover(widgets: readonly unknown[]): boolean {
  return widgets.some((widget) => isRecord(widget) && text(widget.cover).length > 0);
}

function fallbackLayout(widgets: readonly unknown[]): WidgetLayout {
  return hasCover(widgets) ? "posters" : "tiles";
}

/** Makes an id unique within the document (the API repeats `13`/`14` across widgets in the sample). */
function uniqueId(base: string, seen: Map<string, number>): string {
  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}#${count + 1}`;
}

function targetOf(widget: Record<string, unknown>, subjectIndex: number, widgetIndex: number): string {
  if (widget.id !== undefined && widget.id !== null && String(widget.id).trim()) {
    return String(widget.id).trim();
  }
  return `widget:${subjectIndex}:${widgetIndex}`;
}

function tileOf(widget: Record<string, unknown>, subjectIndex: number, widgetIndex: number): Tile | null {
  const title = text(widget.name);
  if (!title) return null;
  return {
    title,
    // widgetType "1" in the sample is the text/category entry; use the generic grid icon.
    icon: "grid",
    list: targetOf(widget, subjectIndex, widgetIndex),
  };
}

function mediaOf(widget: Record<string, unknown>, subjectIndex: number, widgetIndex: number, kind: Media["kind"], seen: Map<string, number>): Media | null {
  const title = text(widget.name);
  if (!title) return null;
  const cover = text(widget.cover) || null;
  const desc = text(widget.desc) || null;
  const base = widget.id !== undefined && widget.id !== null && String(widget.id).trim()
    ? String(widget.id).trim()
    : `widget:${subjectIndex}:${widgetIndex}`;
  return {
    id: uniqueId(base, seen),
    kind,
    title,
    overview: desc,
    subtitle: desc,
    poster: cover,
    backdrop: cover,
  };
}

/**
 * Maps a raw widget-home response (`{ subjects: [...] }`) to the host's `Section[]`.
 *
 * - subject `widgetType` `100` → `hero` (all widgets; the hero banner cycles through them),
 *   `105` → `backdrops` (landscape cards), `1081` → `posters` (poster row), `1088` → `tiles` (category entries).
 * - `showTitle: "false"` becomes an empty section title, which `SectionView` treats as "hide the row header".
 * - `desc` is mapped to both `overview` and `subtitle`; `cover` to both `poster` and `backdrop`.
 * - Duplicate widget ids get a `#2`/`#3` suffix so list keys stay unique; a widget without an id gets a
 *   synthetic `widget:<subjectIndex>:<widgetIndex>` id.
 * - Unknown subject widgetTypes fall back to `posters` when any widget has a cover, otherwise `tiles`.
 */
export function mapWidgetHome(raw: unknown, options: WidgetHomeOptions = {}): Section[] {
  const source = isRecord(raw) ? raw : null;
  const subjects = source && Array.isArray(source.subjects) ? source.subjects : [];
  const layouts: Record<string, WidgetLayout> = { ...WIDGET_LAYOUTS, ...(options.layoutOverrides ?? {}) };
  const kind: Media["kind"] = options.kind ?? "movie";
  const seen = new Map<string, number>();
  const sections: Section[] = [];

  subjects.forEach((rawSubject, subjectIndex) => {
    if (!isRecord(rawSubject)) return;
    const widgets = Array.isArray(rawSubject.widgets) ? rawSubject.widgets : [];
    if (widgets.length === 0) return;

    const type = normalizeType(rawSubject.widgetType);
    const layout = layouts[type] ?? fallbackLayout(widgets);
    const title = parseShowTitle(rawSubject.showTitle) ? text(rawSubject.title) : "";
    const list = text(rawSubject.list) || null;

    if (layout === "tiles") {
      const tiles: Tile[] = [];
      widgets.forEach((rawWidget, widgetIndex) => {
        if (!isRecord(rawWidget)) return;
        const tile = tileOf(rawWidget, subjectIndex, widgetIndex);
        if (tile) tiles.push(tile);
      });
      if (tiles.length === 0) return;
      sections.push({
        id: `widget-subject:${subjectIndex}`,
        title,
        layout: "tiles",
        list,
        builtin: null,
        subtitle: null,
        ranked: false,
        columns: null,
        media: [],
        live: [],
        tiles,
        people: [],
        images: [],
        facts: [],
        text: null,
      });
      return;
    }

    const media: Media[] = [];
    widgets.forEach((rawWidget, widgetIndex) => {
      if (!isRecord(rawWidget)) return;
      const item = mediaOf(rawWidget, subjectIndex, widgetIndex, kind, seen);
      if (item) media.push(item);
    });
    if (media.length === 0) return;
    sections.push({
      id: `widget-subject:${subjectIndex}`,
      title,
      layout,
      list,
      builtin: null,
      subtitle: null,
      ranked: false,
      columns: null,
      media,
      live: [],
      tiles: [],
      people: [],
      images: [],
      facts: [],
      text: null,
    });
  });

  return sections;
}
