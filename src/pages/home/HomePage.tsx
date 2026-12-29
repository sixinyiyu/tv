// The dynamic home page: sections come from the chosen media library (`catalog`) plugin's `Catalog.home()`.
// On TV/tablet/desktop the channels live in the top navigation; on phone a compact brand row + channel chips
// sit above the content. The last successful result is cached locally and shown while loading or on failure.
import { computed, List, resource, Scroll, signal, Text, View } from "nsh";
import { AppImage } from "../../components/AppImage";
import type { LiveChannel, Media, Section } from "ntv-native";
import { EndOfList } from "../../components/EndOfList";
import { SectionBlock } from "../../components/SectionBlock";
import { posterSize } from "../../components/MediaPoster";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import {
  cachedHomeSections,
  homeCacheKey,
  homeCatalog,
  loadHomeCatalogSections,
  probeCatalogLists,
  missingSettings,
  pluginConfigOf,
  saveHomeCache,
} from "../../core/plugins";
import {
  activeChannel,
  curatedScheduleTick,
  enabledChannels,
  probeCatalogPref,
  selectChannel,
  selectRootTab,
} from "../../core/prefs";
import {
  Button,
  Card,
  Empty,
  formFactor,
  GAP,
  gutterX,
  Icon,
  IconButton,
  PAD_X,
  Pressable,
  Skeleton,
  TabBarSpacer,
} from "../../components/ui";
import { playLiveChannel, playMediaDirect } from "../../core/playback/direct";
import { watchHistory, type HistoryEntry } from "../../core/playback/history";
import { mainRouteIsTop, nav, rootStack } from "../../router";
import { sectionKey, visibleSections } from "./logic";

interface HomeSource {
  plugin: NonNullable<ReturnType<typeof homeCatalog>>;
  /** The plugin's saved settings, so saving them reloads the sections. */
  config: string;
  /** Whether to hide empty list rows before rendering. */
  probe: boolean;
  /** Re-evaluates Le优选 time windows when the schedule tick changes. */
  refresh: number;
}

function ChannelChip(props: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityLabel={props.label}
      class={`shrink-0 rounded-full px-3.5 py-2 ${props.active ? "bg-primary" : "bg-secondary"}`}
    >
      <Text class={`text-[13px] ${props.active ? "font-bold text-primary-foreground" : "font-medium text-foreground"}`}>
        {props.label}
      </Text>
    </Pressable>
  );
}

function ContinueCard(props: { entry: HistoryEntry; onPress: () => void }) {
  const size = () => {
    const f = formFactor();
    if (f === "tv") return { w: 296, h: 166 };
    if (f === "desktop") return { w: 260, h: 146 };
    if (f === "tablet") return { w: 280, h: 158 };
    return { w: 196, h: 110 };
  };
  const pct = () => (props.entry.duration > 0 ? Math.min(100, Math.max(0, (props.entry.progress / props.entry.duration) * 100)) : 0);
  return (
    <Pressable onPress={props.onPress} accessibilityLabel={props.entry.title} class="rounded-(--radius)">
      <View class="relative overflow-hidden rounded-(--radius) bg-secondary" style={{ width: size().w, height: size().h }}>
        <If when={props.entry.backdrop ?? props.entry.poster ?? null}>
          {(src) => (
            <AppImage src={src()} style={{ objectFit: "cover" }} class="absolute inset-0 w-full h-full" accessibilityLabel={props.entry.title} />
          )}
        </If>
        <View
          class="absolute inset-0"
          style={{ backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,0.82) 100%)" }}
        />
        <View class="absolute left-3 right-3 bottom-3 flex-col gap-0.5">
          <Text class="text-[15px] font-bold text-foreground line-clamp-1">{props.entry.title}</Text>
          <If when={props.entry.episodeName ?? null}>
            {(episode) => <Text class="text-[12px] text-muted-foreground line-clamp-1">{episode()}</Text>}
          </If>
        </View>
        <View class="absolute inset-x-0 bottom-0 h-1 bg-foreground/20">
          <View class="h-full bg-primary" style={{ width: `${pct()}%` }} />
        </View>
      </View>
    </Pressable>
  );
}

function ContinueRow(props: { entries: HistoryEntry[]; showAll: boolean; onOpen: (entry: HistoryEntry) => void }) {
  return (
    <View class={`flex-col ${GAP.compact}`}>
      <View class={`flex-row items-center justify-between ${gutterX()}`}>
        <Text class="text-[21px] font-bold text-foreground">{t("home.continue")}</Text>
        <If when={props.showAll}>
          <Button label={t("common.see_all")} variant="ghost" size="sm" onPress={() => selectRootTab("history")} />
        </If>
      </View>
      <Scroll horizontal class="w-full" scrollbar={false}>
        <View class={`flex-row ${GAP.element} px-1 py-1`}>
          <Each of={props.entries} key={(entry) => entry.key}>
            {(entry) => <ContinueCard entry={entry()} onPress={() => props.onOpen(entry())} />}
          </Each>
        </View>
      </Scroll>
    </View>
  );
}

/** Built-in default layout used when no home plugin is configured or there is no cached data: a brand
 * hero card plus placeholder poster slots (hero + posters, as documented in the fallback note). */
function DefaultHomeFallback(props: { onPlugins: () => void; onRetry?: () => void }) {
  return (
    <View class={`flex-col ${GAP.compact} ${gutterX()}`}>
      <View class="relative w-full overflow-hidden rounded-(--radius) bg-card" style={{ height: formFactor() === "phone" ? 200 : 300 }}>
        <View
          class="absolute inset-0"
          style={{ backgroundImage: "linear-gradient(120deg, rgba(7,9,12,1) 0%, rgba(24,32,42,1) 55%, rgba(38,226,122,0.4) 100%)" }}
        />
        <View class="absolute inset-y-0 left-0 flex-col justify-center gap-2 px-7" style={{ maxWidth: "70%" }}>
          <Text class="text-[13px] font-semibold text-primary">LeTV</Text>
          <Text class="text-[30px] font-bold text-foreground line-clamp-2">{t("plugins.home.none")}</Text>
          <Text class="text-[13px] text-muted-foreground line-clamp-2">{t("plugins.home.hint")}</Text>
          <View class="flex-row flex-wrap items-center gap-2 pt-1">
            <Button label={t("plugins.title")} icon="grid" variant="primary" onPress={props.onPlugins} />
            <If when={props.onRetry}>
              {(retry) => <Button label={t("common.retry")} variant="secondary" onPress={() => retry()()} />}
            </If>
          </View>
        </View>
      </View>
      <View class="flex-row gap-3 pt-2 overflow-hidden">
        <Each of={[0, 1, 2, 3, 4, 5, 6, 7]} key="index">
          {(_, index) => (
            <View
              class="shrink-0 rounded-(--radius) bg-secondary"
              style={{ width: posterSize().w, height: posterSize().h, opacity: Math.max(0.35, 1 - index() * 0.08) }}
            />
          )}
        </Each>
      </View>
    </View>
  );
}

function HomePageSkeleton() {
  const heroHeight = () => (formFactor() === "phone" ? 200 : formFactor() === "tv" ? 348 : 256);
  return (
    <View class={`flex-col ${GAP.section} py-4`} accessibilityElementsHidden>
      <View class={gutterX()}>
        <Skeleton class="w-full rounded-(--radius)" style={{ height: heroHeight() }} />
      </View>
      <Each of={[0, 1]} key="index">
        {(_, index) => (
          <View class={`flex-col ${GAP.compact}`}>
            <View class={`flex-row items-center justify-between ${gutterX()}`}>
              <Skeleton class="h-5" style={{ width: index() === 0 ? 120 : 96 }} round />
            </View>
            <View class="flex-row gap-3 overflow-hidden px-2">
              <Each of={[0, 1, 2, 3, 4, 5]} key="index">
                {() => (
                  <View class="shrink-0 flex-col gap-1.5" style={{ width: posterSize().w }}>
                    <Skeleton class="rounded-(--radius-artwork)" style={{ width: posterSize().w, height: posterSize().h }} />
                    <Skeleton class="h-3 w-3/4" round />
                  </View>
                )}
              </Each>
            </View>
          </View>
        )}
      </Each>
    </View>
  );
}

/** The last non-empty layout that loaded successfully, kept while another source loads or fails. */
const lastGoodHome = signal<Section[] | null>(null);

export function HomePage() {
  const catalog = computed(() => homeCatalog(uiLanguage()));

  const source = computed<HomeSource | null>(() => {
    const plugin = catalog();
    if (!plugin || missingSettings(plugin).length > 0) return null;
    return {
      plugin,
      config: JSON.stringify(plugin.config ?? pluginConfigOf(plugin.id)),
      probe: probeCatalogPref(),
      refresh: plugin.id === "curated" ? curatedScheduleTick() : 0,
    };
  });

  const home = resource<HomeSource | null, Section[] | null>(source, async (input, info) => {
    if (!input) return null;
    let sections = await loadHomeCatalogSections(input.plugin, info.signal);
    if (input.probe) {
      const ids = [...new Set(sections.map((section) => (section.list == null ? "" : String(section.list))).filter(Boolean))];
      try {
        const probed = await probeCatalogLists(input.plugin, ids, info.signal);
        sections = sections.filter((section) => section.list == null || probed.get(String(section.list)) === true);
      } catch {
        // Keep the declared rows when probing itself is unavailable.
      }
    }
    saveHomeCache(homeCacheKey(input.plugin), sections);
    if (sections.length > 0) lastGoodHome.set(sections);
    return sections;
  });

  /** Live sections when the plugin answered; otherwise the cached ones; otherwise nothing. */
  const sections = () => {
    const live = source() ? home() : undefined;
    if (Array.isArray(live)) return visibleSections(live);
    const plugin = catalog();
    if (plugin) {
      const cached = cachedHomeSections(homeCacheKey(plugin));
      if (cached) return visibleSections(cached);
    }
    const fallback = lastGoodHome();
    return fallback ? visibleSections(fallback) : [];
  };
  // Keep a stable array identity between unrelated renders: List treats a new snapshot identity as a data reset.
  // A plugin with missing setup never shows cached rows while its setup card is on screen.
  const rows = computed(() => {
    const plugin = catalog();
    if (!plugin || missingSettings(plugin).length > 0) return [];
    return sections();
  });

  const openList = (listId: string, title: string) => {
    const plugin = catalog();
    if (plugin) nav.openCatalogList(plugin.id, listId, title);
  };
  const openMedia = (media: Media) => {
    const plugin = catalog();
    if (plugin) nav.openDetail(plugin.id, media.id, media.title);
  };
  const openPage = (pageId: string, title: string) => {
    const plugin = catalog();
    if (plugin) nav.openCatalogPage(plugin.id, pageId, title);
  };
  const playMedia = (media: Media) => {
    const plugin = catalog();
    if (plugin && !playMediaDirect(plugin.id, media)) nav.openDetail(plugin.id, media.id, media.title);
  };
  const playLive = (channel: LiveChannel) => {
    const plugin = catalog();
    if (plugin) playLiveChannel(plugin.id, channel);
  };

  // Keep the home data in memory, but release its image-heavy view tree while a pushed page is
  // covering it (NavStack keeps pages mounted); returning re-mounts it from the retained sections.
  const visibleOnTop = () => mainRouteIsTop(rootStack.routes());
  const refresh = () => home.refetch();
  const goPlugins = () => selectRootTab("plugins");
  // The home "continue watching" row belongs to the active home source only; history from another
  // catalog/TVBox source is still available on the dedicated history page.
  const sourceHistory = () => {
    const plugin = catalog();
    const all = watchHistory();
    return plugin ? all.filter((entry) => entry.pluginId === plugin.id) : all;
  };
  const history = () => sourceHistory().slice(0, 8);
  const phone = () => formFactor() === "phone";
  const headingSize = () => (formFactor() === "tv" ? 27 : 21);
  const contentStyle = computed(() => ({ paddingTop: 16, paddingBottom: 24, rowGap: 24 }));

  const homeHeader = () => (
    <View class={`flex-col ${GAP.section}`}>
      <If when={phone()}>
        <View class={`flex-col ${GAP.compact}`}>
          <View class={`flex-row items-center justify-between ${gutterX()}`}>
            <View class="flex-row items-center gap-2">
              <View class="size-8 items-center justify-center rounded-xl bg-primary">
                <Icon name="play" tone="on-primary" />
              </View>
              <Text class="text-[21px] font-bold text-foreground">LeTV</Text>
            </View>
            <View class="flex-row items-center gap-1">
              <IconButton icon="search" label={t("search.title")} variant="ghost" onPress={() => selectRootTab("search")} />
              <IconButton icon="heart" label={t("favorites.title")} variant="ghost" onPress={() => selectRootTab("favorites")} />
              <IconButton icon="history" label={t("history.title")} variant="ghost" onPress={() => selectRootTab("history")} />
              <IconButton icon="refresh" label={t("common.refresh")} variant="ghost" onPress={refresh} />
            </View>
          </View>
          <Scroll horizontal class="w-full" scrollbar={false}>
            <View class={`flex-row ${GAP.compact} ${PAD_X.container} py-1`}>
              <ChannelChip
                label={t("channels.home")}
                active={activeChannel() === "home"}
                onPress={() => selectChannel("home")}
              />
              <Each of={enabledChannels()} key={(channel) => channel.id}>
                {(channel) => (
                  <ChannelChip
                    label={channel().title}
                    active={activeChannel() === channel().id}
                    onPress={() => selectChannel(channel().id)}
                  />
                )}
              </Each>
            </View>
          </Scroll>
        </View>
      </If>

      <If when={!phone()}>
        <View class={`flex-row items-center justify-between ${gutterX()}`}>
          <View class="min-w-0 flex-1 flex-row items-center gap-2">
            <Text class="font-bold text-foreground" style={{ fontSize: headingSize() }}>
              {t("main.home")}
            </Text>
            <If when={catalog()?.name ?? null}>
              {(name) => <Text class="min-w-0 shrink text-[13px] text-muted-foreground line-clamp-1">{name()}</Text>}
            </If>
          </View>
          <IconButton icon="refresh" label={t("common.refresh")} variant="ghost" onPress={refresh} />
        </View>
      </If>

      <If when={history().length > 0}>
        <ContinueRow
          entries={history()}
          showAll={sourceHistory().length > 8}
          onOpen={(entry) => nav.openDetail(entry.pluginId, entry.mediaId, entry.title)}
        />
      </If>

      <If when={!catalog()}>
        <DefaultHomeFallback onPlugins={goPlugins} />
      </If>

      <If when={!!catalog()}>
        <If when={missingSettings(catalog()!).length > 0}>
          <View class={gutterX()}>
            <Card padded>
              <View class={`flex-col ${GAP.compact}`}>
                <Text class="text-[15px] font-semibold text-foreground">{t("plugins.needs_setup")}</Text>
                <Text class="text-[13px] text-muted-foreground">{catalog()?.name ?? ""}</Text>
                <Button label={t("plugins.config.title")} icon="gear" variant="secondary" onPress={goPlugins} />
              </View>
            </Card>
          </View>
        </If>

        <If when={missingSettings(catalog()!).length === 0}>
          <If
            when={home.loading() && rows().length === 0}
            else={
              <If when={home.error() !== undefined && rows().length === 0}>
                <DefaultHomeFallback onPlugins={goPlugins} onRetry={refresh} />
              </If>
            }
          >
            <HomePageSkeleton />
          </If>

          <If when={home.error() !== undefined && rows().length > 0}>
            <View class={`flex-row items-center justify-between ${gutterX()}`}>
              <Text class="text-[13px] text-muted-foreground">{t("common.failed")}</Text>
              <Button label={t("common.retry")} variant="ghost" size="sm" onPress={refresh} />
            </View>
          </If>

          <If when={!home.loading() && home.error() === undefined && rows().length === 0}>
            <Empty icon="film" title={t("common.none")}>
              <Button label={t("common.retry")} variant="secondary" onPress={refresh} />
            </Empty>
          </If>
        </If>
      </If>
    </View>
  );

  const homeFooter = () => (
    <View class={`flex-col ${GAP.compact}`}>
      <If when={rows().length > 0 && !home.loading() && home.error() === undefined}>
        <EndOfList />
      </If>
      <If when={phone()}>
        <TabBarSpacer />
      </If>
    </View>
  );

  return (
    <If when={visibleOnTop()} else={<View class="flex-1" />}>
      <List
        class="flex-1"
        each={rows()}
        keyExtractor={(section) => sectionKey(section)}
        estimatedItemSize={320}
        contentStyle={contentStyle()}
        header={homeHeader}
        footer={homeFooter}
      >
        {(section) => (
          <SectionBlock
            section={section()}
            plugin={catalog()!}
            onOpenList={openList}
            onOpenMedia={openMedia}
            onPlayMedia={playMedia}
            onPlayLive={playLive}
            onOpenPage={openPage}
          />
        )}
      </List>
    </If>
  );
}
