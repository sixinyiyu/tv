// One catalog Section block. When a media row (`hero` / `posters` / `backdrops`) carries only a `list`
// id (the built-in Douban plugin does this), it lazy-loads page 1 with `Catalog.list(list, 1)` and merges
// it into the section before rendering with SectionView.
import { computed, resource, Text, View } from "nsh";
import type { LiveChannel, Media, Section } from "ntv-native";
import { t } from "../core/i18n";
import { loadCatalogList, type PluginInfo } from "../core/plugins";
import { Button, GAP, gutterX, Skeleton } from "./ui";
import { posterSize } from "./MediaPoster";
import { SectionView } from "./SectionView";

export interface SectionBlockProps {
  section: Section;
  plugin: PluginInfo;
  onOpenList: (listId: string, title: string) => void;
  onOpenMedia: (media: Media) => void;
  onPlayMedia?: (media: Media) => void;
  onPlayLive?: (channel: LiveChannel) => void;
  onOpenPage?: (pageId: string, title: string) => void;
}

function SectionLoadingSkeleton(props: { section: Section }) {
  const dimensions = () => {
    if (props.section.layout === "hero") return { w: 300, h: 170 };
    if (props.section.layout === "backdrops") return { w: 260, h: 146 };
    return { w: posterSize().w, h: posterSize().h };
  };
  return (
    <View class={`flex-col ${GAP.compact}`}>
      <View class={`flex-row items-center justify-between ${gutterX()}`}>
        <Text class="text-[21px] font-bold text-foreground">{props.section.title}</Text>
      </View>
      <View class={`flex-row gap-3 overflow-hidden ${gutterX()}`}>
        <Each of={[0, 1, 2, 3, 4, 5]} key="index">
          {(_, index) => (
            <Skeleton
              class="shrink-0"
              style={{
                width: dimensions().w,
                height: dimensions().h,
                opacity: Math.max(0.35, 1 - index() * 0.1),
              }}
            />
          )}
        </Each>
      </View>
    </View>
  );
}

export function SectionBlock(props: SectionBlockProps) {
  const needsList = () =>
    (props.section.layout === "hero" ||
      props.section.layout === "posters" ||
      props.section.layout === "backdrops" ||
      props.section.layout === "row1" ||
      props.section.layout === "row2" ||
      props.section.layout === "row3" ||
      props.section.layout === "row4" ||
      props.section.layout === "list") &&
    props.section.media.length === 0 &&
    !!props.section.list;

  const pageKey = (): string | null => {
    if (!needsList()) return null;
    return `${props.plugin.id}:${props.section.list ?? ""}`;
  };
  const source = computed(() => (needsList() ? { plugin: props.plugin, listId: props.section.list ?? "" } : null));
  const page = resource(source, async (input, info) => {
    if (!input || !input.listId) return null;
    const result = await loadCatalogList(input.plugin, input.listId, 1, info.signal);
    // A recycled row may still hold the previous section's result while the new source loads.
    return { key: `${input.plugin.id}:${input.listId}`, items: result.items };
  });
  const pageItems = () => {
    const loaded = page();
    return loaded && loaded.key === pageKey() ? loaded.items : null;
  };

  const merged = (): Section => {
    if (!needsList()) return props.section;
    const items = pageItems();
    return items && items.length > 0 ? { ...props.section, media: items } : props.section;
  };

  return (
    <If
      when={!needsList() || (pageItems()?.length ?? 0) > 0}
      else={
        <If
          when={page.loading()}
          else={
            <If when={page.error() !== undefined}>
              <View class={`flex-col ${GAP.compact} ${gutterX()}`}>
                <Text class="text-[21px] font-bold text-foreground">{props.section.title}</Text>
                <View class="flex-row items-center gap-2">
                  <Text class="text-[13px] text-muted-foreground">{t("common.load_failed")}</Text>
                  <Button label={t("common.retry")} size="sm" variant="ghost" onPress={() => page.refetch()} />
                </View>
              </View>
            </If>
          }
        >
          <SectionLoadingSkeleton section={props.section} />
        </If>
      }
    >
      <SectionView
        section={merged()}
        onOpenList={props.onOpenList}
        onOpenMedia={props.onOpenMedia}
        onPlayMedia={props.onPlayMedia}
        onPlayLive={props.onPlayLive}
        onOpenPage={props.onOpenPage}
      />
    </If>
  );
}
