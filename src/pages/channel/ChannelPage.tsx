// A top-navigation content channel declared by the current catalog plugin:
// - `channel.list` → Catalog.list() poster grid with paging
// - `channel.page` → Catalog.page() declarative page (topic/channel/campaign templates)
import { computed, effect, signal, Text, untracked, View } from "nsh";
import type { Media } from "ntv-native";
import { Button, Empty, gutterX } from "../../components/ui";
import { PosterGridSkeleton } from "../../components/PosterGridSkeleton";
import { VirtualPosterGrid } from "../../components/VirtualPosterGrid";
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
  const title = () => def()?.title ?? t("channels.title");

  return (
    <>
      <If when={!!catalog() && !!pageId()}>
        <CatalogPageView plugin={catalog()!} pageId={pageId()} title={title()} />
      </If>

      <If when={!pageId()}>
        <View class="min-h-0 flex-1 flex-col">
          <View class={`flex-row items-center justify-between ${gutterX()} pb-2 pt-4`}>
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
                <Empty icon="film" title={t("channels.empty")} />
              </View>
            </If>

            <If when={state().items.length > 0}>
              <VirtualPosterGrid
                items={state().items}
                onOpen={(item) => {
                  const p = catalog();
                  if (p) nav.openDetail(p.id, item.id, item.title);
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
      </If>
    </>
  );
}
