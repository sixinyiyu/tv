// One catalog Section block. When a media row (`hero` / `posters` / `backdrops`) carries only a `list`
// id (the built-in Douban plugin does this), it lazy-loads page 1 with `Catalog.list(list, 1)` and merges
// it into the section before rendering with SectionView.
import { computed, resource, Text, View } from "nsh";
import type { Media, Section } from "ntv-native";
import { t } from "../core/i18n";
import { loadCatalogList, type PluginInfo } from "../core/plugins";
import { Button, GAP, gutterX, Spinner } from "./ui";
import { SectionView } from "./SectionView";

export interface SectionBlockProps {
  section: Section;
  plugin: PluginInfo;
  onOpenList: (listId: string, title: string) => void;
  onOpenMedia: (media: Media) => void;
  onOpenPage?: (pageId: string, title: string) => void;
}

export function SectionBlock(props: SectionBlockProps) {
  const needsList = () =>
    (props.section.layout === "hero" || props.section.layout === "posters" || props.section.layout === "backdrops") &&
    props.section.media.length === 0 &&
    !!props.section.list;

  const source = computed(() => (needsList() ? { plugin: props.plugin, listId: props.section.list ?? "" } : null));
  const page = resource(source, async (input, info) => {
    if (!input || !input.listId) return null;
    return loadCatalogList(input.plugin, input.listId, 1, info.signal);
  });

  const merged = (): Section => {
    if (!needsList()) return props.section;
    const items = page()?.items;
    return items && items.length > 0 ? { ...props.section, media: items } : props.section;
  };

  return (
    <If
      when={!needsList() || (page()?.items.length ?? 0) > 0}
      else={
        <View class={`flex-col ${GAP.compact} ${gutterX()}`}>
          <Text class="text-[21px] font-bold text-foreground">{props.section.title}</Text>
          <If
            when={page.loading()}
            else={
              <View class="flex-row items-center gap-2">
                <Text class="text-[13px] text-muted-foreground">{t("common.load_failed")}</Text>
                <Button label={t("common.retry")} size="sm" variant="ghost" onPress={() => page.refetch()} />
              </View>
            }
          >
            <View class="flex-row items-center gap-2">
              <Spinner size="sm" tone="muted" />
              <Text class="text-[13px] text-muted-foreground">{t("common.loading")}</Text>
            </View>
          </If>
        </View>
      }
    >
      <SectionView
        section={merged()}
        onOpenList={props.onOpenList}
        onOpenMedia={props.onOpenMedia}
        onOpenPage={props.onOpenPage}
      />
    </If>
  );
}
