// A catalog plugin's list page: one home row or category tile's items (`catalog.list`), paginated
// through a virtualized poster grid. Reached from the home page; a plugin that disappeared while
// installed shows the missing state instead.
import { computed, effect, signal, Text, untracked, View } from "nsh";
import type { Media } from "ntv-native";
import { Button, Empty, formFactor, gutterX, IconButton, Page } from "../../components/ui";
import { PosterGridSkeleton } from "../../components/PosterGridSkeleton";
import { VirtualPosterGrid } from "../../components/VirtualPosterGrid";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import { findPluginById, loadCatalogList } from "../../core/plugins";
import { playMediaDirect } from "../../core/playback/direct";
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
    return findPluginById(language, props.route.pluginId);
  });

  const state = signal<ListState>({ items: [], hasMore: false, loading: false, error: null, loaded: false });
  const pageNumber = signal(1);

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

  return (
    <Page title={props.route.title} onBack={() => nav.pop()} popOnBack>
      <View class="min-h-0 flex-1 flex-col">
        <View class={`${gutterX()} pb-2 pt-4`}>
          <View class="flex-row items-center gap-2">
            <If when={formFactor() === "desktop"}>
              <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => nav.pop()} />
            </If>
            <Text class="text-[27px] font-bold text-foreground">{props.route.title}</Text>
          </View>
        </View>

        <If when={!plugin()}>
          <View class="flex-1 items-center justify-center">
            <Empty icon="alert" title={t("plugins.missing")}>
              <Button label={t("common.back")} variant="secondary" onPress={() => nav.pop()} />
            </Empty>
          </View>
        </If>

        <If when={!!plugin()}>
          <If when={state().loading && state().items.length === 0}>
            <PosterGridSkeleton />
          </If>

          <If when={state().error !== null && state().items.length === 0}>
            <View class="flex-1 items-center justify-center">
              <Empty icon="alert" title={t("common.load_failed")} description={state().error ?? undefined}>
                <Button label={t("common.retry")} variant="secondary" onPress={retry} />
              </Empty>
            </View>
          </If>

          <If when={state().loaded && state().error === null && state().items.length === 0}>
            <View class="flex-1 items-center justify-center">
              <Empty icon="film" title={t("media.list_empty")} />
            </View>
          </If>

          <If when={state().items.length > 0}>
            <VirtualPosterGrid
              items={state().items}
              onOpen={(item) => {
                const info = plugin();
                if (!info) return;
                // Keep the same priority as home/catalog cards: embedded play URLs play directly.
                if (!playMediaDirect(info.id, item)) nav.openDetail(info.id, item.id, item.title);
              }}
              onLoadMore={loadMore}
              loading={state().loading}
              hasMore={state().hasMore}
              error={state().error}
              onRetry={retry}
              showEnd
            />
          </If>
        </If>
      </View>
    </Page>
  );
}
