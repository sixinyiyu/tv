// A catalog plugin's list page: one home row or category tile's items (`catalog.list`), paginated with "load more".
// Reached from the home page; a plugin that disappeared while installed shows the missing state instead.
import { computed, effect, Scroll, signal, Text, untracked, View } from "nsh";
import type { Media } from "ntv-native";
import { Button, Centered, Empty, formFactor, GAP, gutterX, IconButton, Page, Pressable, Spinner } from "../../components/ui";
import { EndOfList } from "../../components/EndOfList";
import { MediaPoster } from "../../components/MediaPoster";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import { listPlugins, loadCatalogList } from "../../core/plugins";
import { nav, type CatalogListRoute } from "../../router";

interface ListState {
  items: Media[];
  hasMore: boolean;
  loading: boolean;
  error: string | null;
  loaded: boolean;
}

export function CatalogListPage(props: { route: CatalogListRoute }) {
  const plugin = computed(() => {
    const language = uiLanguage();
    return listPlugins(language).find((item) => item.id === props.route.pluginId) ?? null;
  });

  const state = signal<ListState>({ items: [], hasMore: false, loading: false, error: null, loaded: false });
  const pageNumber = signal(1);
  const viewportH = signal(0);
  const contentH = signal(0);

  let controller: AbortController | null = null;
  let generation = 0;

  async function load(target: number, reset: boolean) {
    const info = untracked(plugin);
    if (!info) return;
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
      const result = await loadCatalogList(info, props.route.listId, target, request.signal);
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
    const info = plugin();
    if (!info) return;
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

  return (
    <Page title={props.route.title} onBack={() => nav.pop()} popOnBack>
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
          <View class={gutterX()}>
            <View class="flex-row items-center gap-2">
              <If when={formFactor() === "desktop"}>
                <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => nav.pop()} />
              </If>
              <Text class="text-[27px] font-bold text-foreground">{props.route.title}</Text>
            </View>
          </View>

          <If when={!plugin()}>
            <Empty icon="alert" title={t("plugins.missing")}>
              <Button label={t("common.back")} variant="secondary" onPress={() => nav.pop()} />
            </Empty>
          </If>

          <If when={!!plugin()}>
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
              <Empty icon="film" title={t("media.list_empty")} />
            </If>

            <If when={state().items.length > 0}>
              <View class={`flex-row flex-wrap ${GAP.element} ${gutterX()}`}>
                <Each of={state().items} key={(item) => item.id}>
                  {(item) => (
                  <Pressable onPress={() => { const p = plugin(); if (p) nav.openDetail(p.id, item().id, item().title); }} accessibilityLabel={item().title} class="rounded-(--radius)">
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
      </Scroll>
    </Page>
  );
}
