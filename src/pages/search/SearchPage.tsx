// 搜索页: keyword search on the home catalog plugin (Catalog.search), recent searches persisted locally,
// results in a poster grid; selecting a result opens its detail page.
import { effect, Scroll, signal, Text, untracked, View } from "nsh";
import { Input } from "nsh/base";
import type { Media } from "ntv-native";
import { MediaPoster } from "../../components/MediaPoster";
import {
  Button,
  Centered,
  Empty,
  formFactor,
  GAP,
  gutterX,
  IconButton,
  Pressable,
  Spinner,
  TabBarSpacer,
} from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import { addSearchHistory, clearSearchHistory, recentSearches } from "../../core/library/search-history";
import { homeCatalog, searchCatalog } from "../../core/plugins";
import { selectRootTab } from "../../core/prefs";
import { nav } from "../../router";

interface SearchState {
  items: Media[];
  hasMore: boolean;
  loading: boolean;
  error: string | null;
  loaded: boolean;
}

export function SearchPage() {
  const keyword = signal("");
  const query = signal("");
  const pageNumber = signal(1);
  const state = signal<SearchState>({ items: [], hasMore: false, loading: false, error: null, loaded: false });
  let controller: AbortController | null = null;
  let generation = 0;

  async function run(target: number, reset: boolean) {
    const plugin = homeCatalog(uiLanguage());
    const text = query().trim();
    if (!text) return;
    if (!plugin) {
      state.update((current) => ({ ...current, loading: false, error: t("search.no_catalog"), loaded: true, items: [], hasMore: false }));
      return;
    }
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
      const result = await searchCatalog(plugin, text, target, request.signal);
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

  const submit = (text?: string) => {
    const value = (text ?? keyword()).trim();
    if (!value) return;
    keyword.set(value);
    addSearchHistory(value);
    query.set(value);
    untracked(() => void run(1, true));
  };

  const clear = () => {
    keyword.set("");
    query.set("");
    state.set({ items: [], hasMore: false, loading: false, error: null, loaded: false });
  };

  const openMedia = (media: Media) => {
    const plugin = homeCatalog(uiLanguage());
    if (plugin) nav.openDetail(plugin.id, media.id, media.title);
  };

  // Abort an in-flight search when the page goes away.
  effect(() => () => {
    generation++;
    controller?.abort();
    controller = null;
  });

  const phone = () => formFactor() === "phone";

  return (
    <Scroll class="flex-1">
      <View class={`flex-1 flex-col ${GAP.section} py-4`}>
        <View class={`flex-row items-center gap-2 ${gutterX()}`}>
          <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => selectRootTab("home")} />
          <Text class="text-[27px] font-bold text-foreground">{t("search.title")}</Text>
        </View>

        <View class={`flex-row items-center gap-2 ${gutterX()}`}>
          <View class="min-w-0 flex-1">
            <Input
              value={keyword()}
              placeholder={t("search.placeholder")}
              onChange={({ value }) => keyword.set(value)}
              onSubmit={({ text }) => submit(text)}
              returnKeyType="search"
              class="w-full rounded-full bg-secondary px-4 py-3 text-[15px] text-foreground"
            />
          </View>
          <Button label={t("main.search")} icon="search" variant="primary" onPress={() => submit()} />
        </View>

        {/* recent searches / hint */}
        <If when={query().trim() === ""}>
          <View class={`flex-col ${GAP.compact} ${gutterX()}`}>
            <If
              when={recentSearches().length > 0}
              else={<Empty icon="search" title={t("search.empty_hint")} />}
            >
              <View class="flex-row items-center justify-between">
                <Text class="text-[15px] font-semibold text-muted-foreground">{t("search.recent")}</Text>
                <Button label={t("search.clear_recent")} size="sm" variant="ghost" onPress={clearSearchHistory} />
              </View>
              <View class="flex-row flex-wrap items-center gap-2">
                <Each of={recentSearches()} key="index">
                  {(term) => (
                    <Button label={term()} size="sm" variant="secondary" onPress={() => submit(term())} />
                  )}
                </Each>
              </View>
            </If>
          </View>
        </If>

        {/* results */}
        <If when={query().trim() !== ""}>
          <If when={state().loading && state().items.length === 0}>
            <Centered>
              <View class="items-center gap-3">
                <Spinner size="md" tone="muted" />
                <Text class="text-[15px] text-muted-foreground">{t("common.loading")}</Text>
              </View>
            </Centered>
          </If>

          <If when={state().error !== null && state().items.length === 0}>
            <Empty icon="alert" title={t("search.failed")} description={state().error ?? undefined}>
              <Button label={t("common.retry")} variant="secondary" onPress={() => void run(1, true)} />
            </Empty>
          </If>

          <If when={state().loaded && state().error === null && state().items.length === 0}>
            <Empty icon="film" title={t("search.not_found")}>
              <Button label={t("search.clear_recent")} variant="secondary" onPress={clear} />
            </Empty>
          </If>

          <If when={state().items.length > 0}>
            <View class={`flex-col ${GAP.compact}`}>
              <View class={`flex-row items-center justify-between ${gutterX()}`}>
                <Text class="text-[15px] font-semibold text-muted-foreground">{t("search.results")}</Text>
                <Text class="text-[12px] text-muted-foreground">{t("common.count", { count: state().items.length })}</Text>
              </View>
              <View class={`flex-row flex-wrap ${GAP.element} ${gutterX()}`}>
                <Each of={state().items} key={(item) => item.id}>
                  {(item) => (
                    <Pressable
                      onPress={() => openMedia(item())}
                      accessibilityLabel={item().title}
                      class="rounded-(--radius)"
                    >
                      <MediaPoster media={item()} />
                    </Pressable>
                  )}
                </Each>
              </View>
              <If when={state().hasMore}>
                <View class={`${gutterX()} pb-6`}>
                  <Button
                    label={state().loading ? t("common.loading") : t("common.load_more")}
                    variant="secondary"
                    busy={state().loading}
                    onPress={() => void run(pageNumber() + 1, false)}
                  />
                </View>
              </If>
            </View>
          </If>
        </If>
      </View>
      <If when={phone()}>
        <TabBarSpacer />
      </If>
    </Scroll>
  );
}
