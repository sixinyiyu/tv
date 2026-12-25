// A top-navigation content channel declared by the current catalog plugin:
// - `channel.list` → Catalog.list() poster grid with paging
// - `channel.page` → Catalog.page() declarative page (topic/channel/campaign templates)
import { computed, effect, Scroll, signal, Text, untracked, View } from "nsh";
import type { Media } from "ntv-native";
import { EndOfList } from "../../components/EndOfList";
import { MediaPoster } from "../../components/MediaPoster";
import { Button, Centered, Empty, formFactor, GAP, gutterX, Pressable, Spinner, TabBarSpacer } from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import { homeCatalog, loadCatalogList } from "../../core/plugins";
import { channelDef, selectRootTab, type ChannelId } from "../../core/prefs";
import { CatalogPageView } from "../catalog/CatalogPageView";
import { nav } from "../../router";

interface ChannelState {
  items: Media[];
  hasMore: boolean;
  loading: boolean;
  error: string | null;
  loaded: boolean;
}

export function ChannelPage(props: { channel: ChannelId }) {
  const def = computed(() => channelDef(props.channel) ?? null);
  const catalog = computed(() => homeCatalog(uiLanguage()));
  const state = signal<ChannelState>({ items: [], hasMore: false, loading: false, error: null, loaded: false });
  const pageNumber = signal(1);
  const viewportH = signal(0);
  const contentH = signal(0);

  let controller: AbortController | null = null;
  let generation = 0;

  const listId = () => (def() && !def()!.page ? def()!.list ?? "" : "");
  const pageId = () => def()?.page ?? "";

  async function load(target: number, reset: boolean) {
    const info = untracked(catalog);
    const channel = untracked(def);
    if (!info || !channel || channel.page || !channel.list) return;
    controller?.abort();
    const request = new AbortController();
    controller = request;
    const seq = ++generation;
    state.update((current) => ({
      ...current,
      loading: true,
      error: reset ? null : current.error,
      items: reset ? [] : current.items,
      loaded: reset ? false : current.loaded,
    }));
    try {
      const result = await loadCatalogList(info, channel.list, target, request.signal);
      if (seq !== generation) return;
      pageNumber.set(target);
      state.update((current) => ({
        items: reset ? result.items : [...current.items, ...result.items],
        hasMore: result.hasMore,
        loading: false,
        error: null,
        loaded: true,
      }));
    } catch (error) {
      if (seq !== generation) return;
      state.update((current) => ({ ...current, loading: false, error: errorMessage(error), loaded: true }));
    }
  }

  effect(() => {
    const info = catalog();
    const channel = def();
    if (!info || !channel || channel.page || !channel.list) return;
    untracked(() => {
      pageNumber.set(1);
      void load(1, true);
    });
    return () => {
      generation++;
      controller?.abort();
      controller = null;
    };
  });

  const retry = () => void load(1, true);
  const loadMore = () => {
    if (state().loading || state().error !== null || !state().hasMore) return;
    void load(pageNumber() + 1, false);
  };
  const handleScroll = (event: { offset: { y: number }; contentSize: { height: number }; size: { height: number } }) => {
    const remaining = event.contentSize.height - (event.offset.y + event.size.height);
    if (remaining <= 320) loadMore();
  };
  const handleMetrics = () => {
    if (contentH() > 0 && viewportH() > 0 && contentH() - viewportH() <= 320) loadMore();
  };
  const title = () => def()?.title ?? t("channels.title");

  return (
    <>
      <If when={!!catalog() && !!pageId()}>
        <CatalogPageView plugin={catalog()!} pageId={pageId()} title={title()} />
      </If>

      <If when={!pageId()}>
        <Scroll
          class="flex-1"
          onScroll={handleScroll}
          onLayout={({ bounds }) => {
            viewportH.set(bounds.size.height);
            handleMetrics();
          }}
          scrollEventThrottle={100}
        >
          <View
            class={`flex-1 ${GAP.section} py-4`}
            onLayout={({ bounds }) => {
              contentH.set(bounds.size.height);
              handleMetrics();
            }}
          >
            <View class={`flex-row items-center justify-between ${gutterX()}`}>
              <Text class="text-[27px] font-bold text-foreground">{title()}</Text>
              <If when={catalog()?.name ?? null}>
                {(name) => <Text class="text-[13px] text-muted-foreground">{name()}</Text>}
              </If>
            </View>

            <If
              when={!catalog()}
              else={
                <If when={!def() || !listId()}>
                  <Empty icon="film" title={t("channels.unsupported")}>
                    <Button label={t("plugins.title")} icon="grid" variant="secondary" onPress={() => selectRootTab("plugins")} />
                  </Empty>
                </If>
              }
            >
              <Empty icon="film" title={t("plugins.home.none")}>
                <Button label={t("plugins.title")} icon="grid" variant="secondary" onPress={() => selectRootTab("plugins")} />
              </Empty>
            </If>

            <If when={!!catalog() && !!def() && !!listId()}>
              <If when={state().loading && state().items.length === 0}>
                <Centered>
                  <View class="items-center gap-3">
                    <Spinner size="md" tone="muted" />
                    <Text class="text-[15px] text-muted-foreground">{t("common.loading")}</Text>
                  </View>
                </Centered>
              </If>

              <If when={state().error !== null && state().items.length === 0}>
                <Empty icon="alert" title={t("common.load_failed")} description={state().error ?? undefined}>
                  <Button label={t("common.retry")} variant="secondary" onPress={retry} />
                </Empty>
              </If>

              <If when={state().loaded && state().error === null && state().items.length === 0}>
                <Empty icon="film" title={t("channels.empty")} />
              </If>

              <If when={state().items.length > 0}>
                <View class={`flex-row flex-wrap ${GAP.element} ${gutterX()}`}>
                  <Each of={state().items} key={(item) => item.id}>
                    {(item) => (
                      <Pressable
                        onPress={() => {
                          const p = catalog();
                          if (p) nav.openDetail(p.id, item().id, item().title);
                        }}
                        accessibilityLabel={item().title}
                        class="rounded-(--radius)"
                      >
                        <MediaPoster media={item()} />
                      </Pressable>
                    )}
                  </Each>
                </View>
              </If>

              <If when={state().hasMore && state().loading && state().items.length > 0}>
                <View class="flex-row items-center justify-center gap-2 py-6">
                  <Spinner size="sm" tone="muted" />
                  <Text class="text-[12px] text-muted-foreground">{t("common.loading")}</Text>
                </View>
              </If>

              <If when={state().loaded && !state().hasMore && state().error === null && state().items.length > 0}>
                <EndOfList />
              </If>

              <If when={state().error !== null && state().items.length > 0}>
                <View class={`${gutterX()} pb-6`}>
                  <Button label={t("common.retry")} variant="secondary" onPress={retry} />
                </View>
              </If>
            </If>
          </View>
          <If when={formFactor() === "phone"}>
            <TabBarSpacer />
          </If>
        </Scroll>
      </If>
    </>
  );
}
