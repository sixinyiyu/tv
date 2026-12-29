// 分集页: matches the media against every configured playback source (native best-effort batch
// search + strict scoring → bounded Sources.detail requests), lists the source lines and their
// episodes, and starts playback from the selected episode.
import { computed, resource, Scroll, signal, Text, View } from "nsh";
import { AppImage } from "../../components/AppImage";
import type { Episode, Media, PlayLine, SourceItem } from "ntv-native";
import {
  Button,
  Empty,
  formFactor,
  GAP,
  gutterX,
  Page,
  Pressable,
  Skeleton,
} from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import { startPlayback, type PlayItem } from "../../core/playback/session";
import {
  createSourceRef,
  detailSource,
  findPluginById,
  listPlugins,
  loadMediaDetail,
  tryEffortMatchSources,
  type PluginInfo,
} from "../../core/plugins";
import { playbackSources, type PlaybackSourceRecord } from "../../core/sources";
import { matchHintsFromDetail, matchKeywords, matchTargetFrom, type MatchTarget } from "../../core/sources/match";
import { openSettingsSection } from "../../core/prefs";
import { nav, type EpisodesRoute } from "../../router";

interface EpisodeMatch {
  source: PlaybackSourceRecord;
  plugin: PluginInfo;
  item: SourceItem;
  lines: PlayLine[];
}

interface LineChoice {
  match: EpisodeMatch;
  line: PlayLine;
}

/** Only the highest-scoring matched sources get their full lines/episodes loaded. */
const MAX_DETAIL_SOURCES = 12;
const DETAIL_CONCURRENCY = 6;

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(Math.max(limit, 1), items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index]!, index);
    }
  });
  await Promise.all(workers);
  return results;
}

function episodeWidth(): number {
  switch (formFactor()) {
    case "tv":
      return 270;
    case "desktop":
      return 230;
    case "tablet":
      return 238;
    default:
      return 160;
  }
}

function EpisodesSkeleton() {
  const width = episodeWidth();
  return (
    <View class={`flex-col ${GAP.section}`} accessibilityElementsHidden>
      <View class={`flex-col ${GAP.compact} ${gutterX()}`}>
        <Skeleton class="h-4 w-16" round />
        <View class="flex-row flex-wrap gap-2">
          <Each of={[0, 1, 2, 3]} key="index">
            {(_, index) => <Skeleton class={`h-9 rounded-full ${index() === 0 ? "w-36" : "w-28"}`} />}
          </Each>
        </View>
      </View>
      <View class={`flex-row flex-wrap ${GAP.element} ${gutterX()}`}>
        <Each of={[0, 1, 2, 3, 4, 5, 6, 7]} key="index">
          {() => (
            <View class="flex-col gap-1" style={{ width }}>
              <Skeleton class="rounded-(--radius)" style={{ width, height: Math.round((width * 9) / 16) }} />
              <Skeleton class="h-3.5 w-2/3" round />
            </View>
          )}
        </Each>
      </View>
    </View>
  );
}

export function EpisodesPage(props: { route: EpisodesRoute }) {
  const catalog = computed(() => {
    const language = uiLanguage();
    return findPluginById(language, props.route.pluginId);
  });

  const detail = resource(
    () => {
      const info = catalog();
      return info ? { info, id: props.route.mediaId } : null;
    },
    (input, info) => (input ? loadMediaDetail(input.info, input.id, info.signal) : Promise.resolve(null)),
  );

  const matchTarget = computed<MatchTarget>(() => {
    const hints = props.route.hints ?? (detail() ? matchHintsFromDetail(detail()!) : undefined);
    return matchTargetFrom(props.route.title, hints);
  });

  const matchSource = computed(() => ({
    target: matchTarget(),
    sources: playbackSources(),
    language: uiLanguage(),
  }));

  const matches = resource(
    matchSource,
    async (input, info) => {
      if (input.sources.length === 0) return [] as EpisodeMatch[];
      const keywords = matchKeywords(input.target);
      if (keywords.length === 0) return [] as EpisodeMatch[];
      const plugins = listPlugins(input.language);
      const entries = input.sources
        .map((source) => {
          const plugin = plugins.find((item) => item.id === source.pluginId);
          return plugin ? { source, plugin } : null;
        })
        .filter((entry): entry is { source: PlaybackSourceRecord; plugin: PluginInfo } => entry !== null);
      if (entries.length === 0) return [] as EpisodeMatch[];
      const refs = entries.map((entry) => createSourceRef(entry.plugin, entry.source.config, info.signal));
      const candidates = await tryEffortMatchSources(refs, keywords, input.target, 1);
      const ranked = [...candidates]
        .sort((left, right) => right.score - left.score || left.sourceIndex - right.sourceIndex)
        .slice(0, MAX_DETAIL_SOURCES);
      const results = await mapLimit(
        ranked,
        DETAIL_CONCURRENCY,
        async (candidate): Promise<EpisodeMatch | null> => {
          const entry = entries[candidate.sourceIndex];
          if (!entry) return null;
          try {
            const detailData = await detailSource(entry.plugin, entry.source.config, candidate.item.id, info.signal);
            if (!detailData || detailData.lines.length === 0) return null;
            return { source: entry.source, plugin: entry.plugin, item: detailData.item, lines: detailData.lines };
          } catch {
            return null;
          }
        },
      );
      return results.filter((match): match is EpisodeMatch => match !== null);
    },
  );

  const lineIndex = signal(0);
  const choices = computed<LineChoice[]>(() =>
    (matches() ?? []).flatMap((match) => match.lines.map((line) => ({ match, line }))),
  );
  const activeLine = computed<LineChoice | null>(() => {
    const list = choices();
    if (list.length === 0) return null;
    return list[Math.min(Math.max(0, lineIndex()), list.length - 1)] ?? null;
  });

  const media = (): Media =>
    detail()?.media ?? { id: props.route.mediaId, kind: "movie", title: props.route.title };

  const goSources = () => {
    nav.pop();
    openSettingsSection("sources");
  };

  const play = (episodeIndex: number) => {
    const choice = activeLine();
    if (!choice) return;
    const episodes: Episode[] = choice.line.episodes;
    const items: PlayItem[] = episodes.map((episode) => ({
      sourceId: choice.match.source.id,
      pluginId: choice.match.source.pluginId,
      sourceName: choice.match.source.name,
      lineName: choice.line.name,
      episodeName: episode.name,
      episodeUrl: episode.url,
      resolve: episode.resolve,
      key: episode.key ?? null,
      connections: episode.connections,
      subtitles: episode.subtitles,
      headers: episode.headers,
    }));
    startPlayback({
      title: props.route.title,
      mediaId: props.route.mediaId,
      pluginId: props.route.pluginId,
      media: media(),
      items,
      index: episodeIndex,
    });
    nav.openPlayer();
  };

  const retry = () => matches.refetch();
  const poster = () => (detail()?.media.poster ?? null);
  const backdrop = () => (detail()?.media.backdrop ?? detail()?.media.poster ?? null);

  return (
    <Page title={props.route.title} onBack={() => nav.pop()} popOnBack>
      <Scroll class="flex-1">
        <View class={`flex-1 ${GAP.section} py-4`}>
          {/* header */}
          <View class={`flex-row items-center gap-4 ${gutterX()}`}>
            <If when={poster()}>
              {(src) => (
                <View class="w-[96px] h-[132px] shrink-0 overflow-hidden rounded-(--radius) bg-secondary">
                  <AppImage src={src()} style={{ objectFit: "cover" }} class="w-full h-full" accessibilityLabel={props.route.title} />
                </View>
              )}
            </If>
            <View class="min-w-0 flex-1 flex-col gap-1">
              <Text class="text-[30px] font-bold text-foreground line-clamp-1">{props.route.title}</Text>
              <If when={detail() !== null && detail() !== undefined}>
                {() => {
                  const d = () => detail()!;
                  return (
                    <Text class="text-[13px] text-muted-foreground line-clamp-1">
                      {[d().media.year ?? "", ...d().genres, ...d().countries].filter(Boolean).join(" · ")}
                    </Text>
                  );
                }}
              </If>
            </View>
          </View>

          <If when={playbackSources().length === 0}>
            <Empty icon="server" title={t("episodes.no_sources")}>
              <Button label={t("episodes.add_source")} icon="plus" variant="secondary" onPress={goSources} />
            </Empty>
          </If>

          <If when={playbackSources().length > 0}>
            <If when={matches.loading() && (matches() ?? []).length === 0}>
              <EpisodesSkeleton />
            </If>

            <If when={matches.error() !== undefined && (matches() ?? []).length === 0}>
              <Empty icon="alert" title={t("common.load_failed")} description={errorMessage(matches.error())}>
                <Button label={t("common.retry")} variant="secondary" onPress={retry} />
              </Empty>
            </If>

            <If when={!matches.loading() && matches.error() === undefined && (matches() ?? []).length === 0}>
              <Empty icon="film" title={t("episodes.no_match", { title: props.route.title })}>
                <Button label={t("episodes.add_source")} icon="plus" variant="secondary" onPress={goSources} />
              </Empty>
            </If>

            <If when={choices().length > 0}>
              {/* line selector */}
              <View class={`flex-col ${GAP.compact} ${gutterX()}`}>
                <Text class="text-[13px] font-semibold text-muted-foreground">{t("episodes.lines")}</Text>
                <View class="flex-row flex-wrap items-center gap-2">
                  <Each of={choices()} key={(choice, index) => `${choice.match.source.id}:${index}`}>
                    {(choice, index) => (
                      <Button
                        label={`${choice().match.source.name} · ${choice().line.name}`}
                        size="sm"
                        variant={index() === Math.min(lineIndex(), choices().length - 1) ? "primary" : "secondary"}
                        onPress={() => lineIndex.set(index())}
                      />
                    )}
                  </Each>
                </View>
              </View>

              {/* episodes grid */}
              <If when={activeLine() !== null}>
                {() => {
                  const episodes = () => activeLine()?.line.episodes ?? [];
                  const w = () => episodeWidth();
                  return (
                    <View class={`flex-row flex-wrap ${GAP.element} ${gutterX()}`}>
                      <Each of={episodes()} key={(episode, index) => `${index}:${episode.url}`}>
                        {(episode, index) => (
                          <Pressable
                            onPress={() => episode().playable !== false && play(index())}
                            accessibilityLabel={episode().name}
                            class="rounded-(--radius)"
                          >
                            <View class="flex-col gap-1" style={{ width: w() }}>
                              <View
                                class="relative overflow-hidden items-center justify-center rounded-(--radius) bg-secondary"
                                style={{ width: w(), height: Math.round((w() * 9) / 16) }}
                              >
                                <If when={backdrop()}>
                                  {(src) => (
                                    <AppImage
                                      src={src()}
                                      style={{ objectFit: "cover" }}
                                      class="absolute inset-0 w-full h-full"
                                    />
                                  )}
                                </If>
                                <View
                                  class="absolute inset-0"
                                  style={{ backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.7) 100%)" }}
                                />
                                <Text class="absolute left-2 bottom-1 text-[28px] font-bold text-foreground">
                                  {String(index() + 1).padStart(2, "0")}
                                </Text>
                              </View>
                              <Text class="text-[14px] font-medium text-foreground line-clamp-1">{episode().name}</Text>
                            </View>
                          </Pressable>
                        )}
                      </Each>
                    </View>
                  );
                }}
              </If>
            </If>
          </If>
        </View>
      </Scroll>
    </Page>
  );
}
