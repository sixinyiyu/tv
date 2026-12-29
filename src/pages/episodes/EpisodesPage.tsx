// 分集页: matches the media against every configured playback source (native best-effort batch
// search + strict scoring → bounded Sources.detail requests), lists the source lines and their
// episodes, and starts playback from the selected episode.
import { computed, effect, resource, Scroll, signal, Text, untracked, View } from "nsh";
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
  Spinner,
} from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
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
import {
  matchHintsFromDetail,
  matchKeywords,
  matchTargetFrom,
  MIN_MATCH_SCORE,
  type MatchHints,
  type MatchTarget,
} from "../../core/sources/match";
import { reconcileEpisodeMatches } from "./reconcile";
import { openSettingsSection } from "../../core/prefs";
import { nav, type EpisodesRoute } from "../../router";

interface EpisodeMatch {
  source: PlaybackSourceRecord;
  plugin: PluginInfo;
  item: SourceItem;
  lines: PlayLine[];
  score: number;
}

interface LineChoice {
  match: EpisodeMatch;
  line: PlayLine;
  key: string;
}

interface MatchState {
  matches: EpisodeMatch[];
  done: number;
  total: number;
  loading: boolean;
  loaded: boolean;
}

interface MatchInput {
  target: MatchTarget;
  sources: PlaybackSourceRecord[];
  language: string;
}

/** How many playback sources are searched/detailed at once as progressive results arrive. */
const MATCH_CONCURRENCY = 8;
/** One source's whole search + detail cycle is cancelled after this long so it cannot hold a worker. */
const SOURCE_MATCH_TIMEOUT_MS = 12000;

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

  const matchHints = computed<MatchHints | undefined>(() =>
    props.route.hints ?? (detail() ? matchHintsFromDetail(detail()!) : undefined),
  );

  const matchTarget = computed<MatchTarget>(() => matchTargetFrom(props.route.title, matchHints()));

  const expectedEpisodes = computed(() => matchHints()?.episodeCount ?? detail()?.episodeCount ?? null);

  const matchSource = computed<MatchInput>(() => ({
    target: matchTarget(),
    sources: playbackSources(),
    language: uiLanguage(),
  }));

  const matchState = signal<MatchState>({ matches: [], done: 0, total: 0, loading: false, loaded: false });
  const selectedKey = signal<string | null>(null);
  let controller: AbortController | null = null;
  let generation = 0;

  /**
   * Matches and details sources progressively: each worker owns one source (search → detail) and
   * publishes its match immediately, so the page never waits for the slowest source before
   * showing the first usable lines.
   */
  async function runMatch(input: MatchInput) {
    controller?.abort();
    const request = new AbortController();
    controller = request;
    const seq = ++generation;
    const keywords = matchKeywords(input.target);
    const plugins = listPlugins(input.language);
    const entries = input.sources
      .map((source) => {
        const plugin = plugins.find((item) => item.id === source.pluginId);
        return plugin ? { source, plugin } : null;
      })
      .filter((entry): entry is { source: PlaybackSourceRecord; plugin: PluginInfo } => entry !== null);
    selectedKey.set(null);
    matchState.set({
      matches: [],
      done: 0,
      total: entries.length,
      loading: entries.length > 0 && keywords.length > 0,
      loaded: entries.length === 0 || keywords.length === 0,
    });
    if (entries.length === 0 || keywords.length === 0) return;

    let next = 0;
    const worker = async () => {
      while (true) {
        if (request.signal.aborted || seq !== generation) return;
        const index = next++;
        if (index >= entries.length) return;
        const entry = entries[index]!;
        let match: EpisodeMatch | null = null;
        const sourceRequest = new AbortController();
        const abortSource = () => sourceRequest.abort();
        request.signal.addEventListener("abort", abortSource);
        const deadline = setTimeout(() => sourceRequest.abort(), SOURCE_MATCH_TIMEOUT_MS);
        try {
          const ref = createSourceRef(entry.plugin, entry.source.config, sourceRequest.signal);
          const candidates = await tryEffortMatchSources([ref], keywords, input.target, 1);
          const candidate = candidates[0];
          if (candidate && candidate.score >= MIN_MATCH_SCORE) {
            const detailData = await detailSource(entry.plugin, entry.source.config, candidate.item.id, sourceRequest.signal);
            if (detailData && detailData.lines.length > 0) {
              match = {
                source: entry.source,
                plugin: entry.plugin,
                item: detailData.item,
                lines: detailData.lines,
                score: candidate.score,
              };
            }
          }
        } catch {
          // One broken/slow source must not block or fail the whole match.
        } finally {
          clearTimeout(deadline);
          request.signal.removeEventListener("abort", abortSource);
        }
        if (seq !== generation || request.signal.aborted) return;
        matchState.update((current) => {
          const done = Math.min(current.total, current.done + 1);
          return {
            ...current,
            matches: match ? [...current.matches, match] : current.matches,
            done,
            loading: done < current.total,
            loaded: done >= current.total,
          };
        });
      }
    };
    await Promise.all(Array.from({ length: Math.min(MATCH_CONCURRENCY, entries.length) }, () => worker()));
    if (seq === generation) {
      matchState.update((current) => ({ ...current, loading: false, loaded: true }));
    }
  }

  effect(() => {
    const input = matchSource();
    untracked(() => void runMatch(input));
    return () => {
      generation++;
      controller?.abort();
      controller = null;
    };
  });

  /** Sources whose episode counts disagree with the catalog/consensus are hidden as impostors. */
  const reconciled = computed(() => reconcileEpisodeMatches(matchState().matches, expectedEpisodes()));
  const rankedMatches = computed(() => [...reconciled().matches].sort((left, right) => right.score - left.score));
  const choices = computed<LineChoice[]>(() =>
    rankedMatches().flatMap((match) =>
      match.lines.map((line, index) => ({
        match,
        line,
        key: `${match.source.id}:${match.item.id}:${index}`,
      })),
    ),
  );
  const activeLine = computed<LineChoice | null>(() => {
    const list = choices();
    if (list.length === 0) return null;
    const selected = selectedKey();
    return (selected ? list.find((choice) => choice.key === selected) : undefined) ?? list[0] ?? null;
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
            <If when={matchState().loading && choices().length === 0}>
              <EpisodesSkeleton />
            </If>

            <If when={matchState().loading}>
              <View class={`flex-row items-center gap-2 ${gutterX()}`}>
                <Spinner size="sm" tone="muted" />
                <Text class="text-[13px] text-muted-foreground">
                  {t("episodes.matching_progress", {
                    done: matchState().done,
                    total: matchState().total,
                  })}
                </Text>
              </View>
            </If>

            <If when={reconciled().hidden > 0}>
              <Text class={`text-[12px] text-muted-foreground ${gutterX()}`}>
                {t("episodes.filtered", { count: reconciled().hidden })}
              </Text>
            </If>

            <If when={!matchState().loading && matchState().loaded && choices().length === 0}>
              <Empty icon="film" title={t("episodes.no_match", { title: props.route.title })}>
                <Button label={t("episodes.add_source")} icon="plus" variant="secondary" onPress={goSources} />
              </Empty>
            </If>

            <If when={choices().length > 0}>
              {/* line selector */}
              <View class={`flex-col ${GAP.compact} ${gutterX()}`}>
                <Text class="text-[13px] font-semibold text-muted-foreground">{t("episodes.lines")}</Text>
                <View class="flex-row flex-wrap items-center gap-2">
                  <Each of={choices()} key={(choice) => choice.key}>
                    {(choice) => (
                      <Button
                        label={`${choice().match.source.name} · ${choice().line.name} · ${t("episodes.episode_count", {
                          count: choice().line.episodes.length,
                        })}`}
                        size="sm"
                        variant={choice().key === activeLine()?.key ? "primary" : "secondary"}
                        onPress={() => selectedKey.set(choice().key)}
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
