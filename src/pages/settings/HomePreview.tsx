// A small visual wireframe of one home section: the thumbnail shows the shape of the layout (banner,
// poster row, grid, category chips, live cards...) while the text names its actual content and layout.
import { Text, View } from "nsh";
import type { Section } from "ntv-native";
import { t } from "../../core/i18n";

const THUMB_W = 104;
const THUMB_H = 60;
const INNER_W = 88;

function Bar(props: { width: number; height?: number; round?: boolean; class?: string }) {
  return (
    <View
      class={`${props.round ? "rounded-full" : "rounded-sm"} ${props.class ?? "bg-secondary"}`}
      style={{ width: props.width, height: props.height ?? 4 }}
    />
  );
}

function PosterCell(props: { width: number; height: number }) {
  return (
    <View class="flex-col gap-1" style={{ width: props.width }}>
      <View class="rounded-sm bg-secondary" style={{ width: props.width, height: props.height }} />
      <View class="rounded-full bg-secondary" style={{ width: Math.max(8, props.width - 2), height: 3 }} />
    </View>
  );
}

function Thumbnail(props: { section: Section }) {
  const layout = () => props.section.layout;
  const gridCols = () => {
    switch (layout()) {
      case "row2":
        return 2;
      case "row3":
        return 3;
      case "row4":
        return 4;
      case "list":
        return 1;
      default:
        return layout() === "row1" ? 1 : 4;
    }
  };
  const gridCells = () => Array.from({ length: gridCols() * 2 }, (_, index) => index);
  const gridCellW = () => (INNER_W - (gridCols() - 1) * 3) / gridCols();
  const gridCellH = () => 12;

  const visual = () => {
    switch (layout()) {
      case "hero":
        return (
          <View class="flex-1 flex-col justify-end gap-1 rounded-md bg-secondary p-2">
            <Bar width={30} height={4} class="bg-foreground/25" />
            <Bar width={54} height={5} class="bg-foreground/25" />
            <Bar width={40} height={4} class="bg-foreground/25" />
          </View>
        );
      case "posters":
        return (
          <View class="flex-1 flex-row items-start gap-1">
            <Each of={[0, 1, 2, 3]} key="index">
              {(_, index) => <PosterCell width={(INNER_W - 9) / 4} height={34} />}
            </Each>
          </View>
        );
      case "backdrops":
        return (
          <View class="flex-1 flex-row items-start gap-1">
            <Each of={[0, 1]} key="index">
              {(_, index) => (
                <View class="flex-col gap-1" style={{ width: (INNER_W - 3) / 2 }}>
                  <View class="rounded-sm bg-secondary" style={{ width: (INNER_W - 3) / 2, height: 30 }} />
                  <Bar width={42} height={3} />
                </View>
              )}
            </Each>
          </View>
        );
      case "row1":
      case "row2":
      case "row3":
      case "row4":
        return (
          <View class="flex-1 flex-row flex-wrap items-start content-start gap-1">
            <Each of={gridCells()} key="index">
              {(_, index) => <PosterCell width={gridCellW()} height={gridCellH()} />}
            </Each>
          </View>
        );
      case "list":
        return (
          <View class="flex-1 flex-col justify-center gap-1.5">
            <Each of={[0, 1, 2]} key="index">
              {(_, index) => (
                <View class="flex-row items-center gap-1.5">
                  <View class="rounded-sm bg-secondary" style={{ width: 10, height: 10 }} />
                  <Bar width={index() === 1 ? 58 : 68} height={4} />
                </View>
              )}
            </Each>
          </View>
        );
      case "tiles":
        return (
          <View class="flex-1 flex-row flex-wrap items-center content-center gap-1">
            <Each of={[32, 40, 28, 36, 30, 44]} key="index">
              {(width) => <View class="rounded-full bg-secondary" style={{ width: width(), height: 10 }} />}
            </Each>
          </View>
        );
      case "live":
        return (
          <View class="flex-1 flex-row flex-wrap items-center content-center gap-1">
            <Each of={[0, 1, 2, 3]} key="index">
              {(_, index) => (
                <View class="flex-row items-center gap-1 rounded bg-secondary px-1 py-1" style={{ width: (INNER_W - 3) / 2 }}>
                  <View class="size-3 rounded-full bg-foreground/20" />
                  <Bar width={index() % 2 === 0 ? 22 : 18} height={3} class="bg-foreground/20" />
                </View>
              )}
            </Each>
          </View>
        );
      case "people":
        return (
          <View class="flex-1 flex-row items-center justify-center gap-2">
            <Each of={[0, 1, 2]} key="index">
              {() => (
                <View class="items-center gap-1">
                  <View class="size-6 rounded-full bg-secondary" />
                  <Bar width={14} height={3} />
                </View>
              )}
            </Each>
          </View>
        );
      case "images":
        return (
          <View class="flex-1 flex-row items-center gap-1">
            <Each of={[0, 1, 2]} key="index">
              {() => <View class="flex-1 rounded-sm bg-secondary" style={{ height: 34 }} />}
            </Each>
          </View>
        );
      case "facts":
        return (
          <View class="flex-1 flex-col justify-center gap-1.5">
            <Each of={[0, 1, 2]} key="index">
              {() => (
                <View class="flex-row items-center gap-2">
                  <Bar width={18} height={4} />
                  <Bar width={54} height={4} />
                </View>
              )}
            </Each>
          </View>
        );
      case "text":
      default:
        return (
          <View class="flex-1 flex-col justify-center gap-1.5">
            <Bar width={76} height={4} />
            <Bar width={66} height={4} />
            <Bar width={48} height={4} />
          </View>
        );
    }
  };

  return (
    <View class="shrink-0 overflow-hidden rounded-lg bg-background/70 p-2" style={{ width: THUMB_W, height: THUMB_H }}>
      {visual()}
    </View>
  );
}

function layoutLabel(section: Section): string {
  switch (section.layout) {
    case "hero":
      return t("channels.layout.hero");
    case "posters":
      return t("channels.layout.posters");
    case "backdrops":
      return t("channels.layout.backdrops");
    case "row1":
      return t("channels.layout.row1");
    case "row2":
      return t("channels.layout.row2");
    case "row3":
      return t("channels.layout.row3");
    case "row4":
      return t("channels.layout.row4");
    case "list":
      return t("channels.layout.list");
    case "live":
      return t("channels.layout.live");
    case "tiles":
      return t("channels.layout.tiles");
    case "people":
      return t("channels.layout.people");
    case "images":
      return t("channels.layout.images");
    case "facts":
      return t("channels.layout.facts");
    case "text":
      return t("channels.layout.text");
    default:
      return t("channels.layout.generic");
  }
}

/** One row of the home layout preview: a miniature shape plus the real section title and friendly type name. */
export function HomeSectionPreview(props: { section: Section; index: number }) {
  const title = () => props.section.title.trim() || layoutLabel(props.section);
  return (
    <View class="flex-row items-center gap-3 rounded-xl bg-secondary/35 p-2">
      <Thumbnail section={props.section} />
      <View class="min-w-0 flex-1 flex-col gap-1">
        <Text class="text-[14px] font-semibold text-foreground line-clamp-1">{title()}</Text>
        <Text class="text-[12px] font-medium text-primary">{layoutLabel(props.section)}</Text>
        <If when={props.section.subtitle ?? null}>
          {(subtitle) => (
            <Text class="text-[11px] text-muted-foreground line-clamp-1">{subtitle()}</Text>
          )}
        </If>
      </View>
      <Text class="shrink-0 text-[12px] font-semibold text-muted-foreground">{props.index + 1}</Text>
    </View>
  );
}
