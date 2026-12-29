// 音乐页: searches every configured music source for a keyword, lists the merged results, starts
// audio playback, or matches a track across all configured sources (`换源播放`).
import { effect, Scroll, signal, Text, untracked, View } from "nsh";
import { Input } from "nsh/base";
import type { MusicItem } from "ntv-native";
import { AppImage } from "../../components/AppImage";
import {
  Button,
  Card,
  Empty,
  GAP,
  gutterX,
  Icon,
  IconButton,
  Spinner,
  TabBarSpacer,
} from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import {
  matchMusicSources,
  musicPluginOf,
  musicSources,
  searchMusicSource,
  type MusicSourceRecord,
} from "../../core/music";
import { startMusicPlayback, type MusicPlayItem } from "../../core/music/session";
import { openSettingsSection, selectRootTab } from "../../core/prefs";
import { nav } from "../../router";

interface MusicResult {
  source: MusicSourceRecord;
  pluginId: string;
  sourceName: string;
  item: MusicItem;
}

interface MusicSearchState {
  items: MusicResult[];
  loading: boolean;
  error: string | null;
  loaded: boolean;
}

function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function MusicPage() {
  const keyword = signal("");
  const query = signal("");
  const state = signal<MusicSearchState>({ items: [], loading: false, error: null, loaded: false });
  const matchingId = signal<string | null>(null);
  const notice = signal<string | null>(null);
  let controller: AbortController | null = null;
  let generation = 0;

  const sourceCount = () => musicSources().length;

  async function runSearch(text: string) {
    const value = text.trim();
    if (!value) return;
    controller?.abort();
    const request = new AbortController();
    controller = request;
    const seq = ++generation;
    const sources = musicSources();
    if (sources.length === 0) {
      state.set({ items: [], loading: false, error: null, loaded: true });
      return;
    }
    state.update((current) => ({ ...current, loading: true, error: null, items: [], loaded: false }));
    notice.set(null);
    try {
      const settled = await Promise.allSettled(
        sources.map(async (source) => {
          const plugin = musicPluginOf(source, uiLanguage());
          if (!plugin) throw new Error(t("music.plugin_missing"));
          const page = await searchMusicSource(plugin, source.config, value, 1, "music", request.signal);
          return { source, pluginId: plugin.id, page };
        }),
      );
      if (seq !== generation) return;
      const items: MusicResult[] = [];
      const errors: string[] = [];
      for (const result of settled) {
        if (result.status === "fulfilled") {
          const { source, pluginId, page } = result.value;
          for (const item of page.items ?? []) {
            items.push({ source, pluginId, sourceName: source.name, item });
          }
        } else if (!request.signal.aborted) {
          const message = errorMessage(result.reason);
          if (message) errors.push(message);
        }
      }
      state.set({
        items,
        loading: false,
        error: items.length === 0 && errors.length > 0 ? errors[0] : null,
        loaded: true,
      });
    } catch (error) {
      if (seq !== generation) return;
      state.set({ items: [], loading: false, error: errorMessage(error), loaded: true });
    }
  }

  const submit = (text?: string) => {
    const value = (text ?? keyword()).trim();
    if (!value) return;
    keyword.set(value);
    query.set(value);
    untracked(() => void runSearch(value));
  };

  effect(() => () => {
    generation++;
    controller?.abort();
    controller = null;
  });

  const playList = (entries: MusicResult[], selectedIndex = 0) => {
    const items: MusicPlayItem[] = entries.map((entry) => ({
      sourceId: entry.source.id,
      pluginId: entry.pluginId,
      sourceName: entry.sourceName,
      item: entry.item,
    }));
    startMusicPlayback(entries[selectedIndex]?.item.title ?? t("music.title"), items, selectedIndex);
    nav.openMusicPlayer();
  };

  async function matchAndPlay(entry: MusicResult) {
    const key = `${entry.source.id}:${entry.item.id}`;
    matchingId.set(key);
    notice.set(null);
    try {
      const candidates = await matchMusicSources(
        {
          title: entry.item.title,
          artist: entry.item.artist ?? null,
          album: entry.item.album ?? null,
          duration: entry.item.duration ?? null,
        },
        uiLanguage(),
      );
      if (candidates.length === 0) {
        notice.set(t("music.match_none"));
        return;
      }
      const entries: MusicResult[] = candidates.map((candidate) => {
        const source = musicSources().find((item) => item.id === candidate.sourceId);
        return {
          source: source!,
          pluginId: candidate.pluginId,
          sourceName: candidate.sourceName,
          item: candidate.item,
        };
      });
      playList(entries, 0);
    } catch (error) {
      notice.set(t("music.match_failed", { reason: errorMessage(error) }));
    } finally {
      matchingId.set(null);
    }
  }

  return (
    <View class="min-h-0 flex-1 flex-col">
      <View class={`flex-col ${GAP.compact} ${gutterX()} pb-2 pt-4`}>
        <View class="flex-row items-center gap-2">
          <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => selectRootTab("home")} />
          <View class="min-w-0 flex-1 flex-col">
            <Text class="text-[27px] font-bold text-foreground">{t("music.title")}</Text>
            <Text class="text-[13px] text-muted-foreground">
              {sourceCount() > 0 ? t("music.sources_line", { count: sourceCount() }) : t("music.no_sources")}
            </Text>
          </View>
          <Button
            label={t("music.manage_sources")}
            icon="gear"
            size="sm"
            variant="secondary"
            onPress={() => openSettingsSection("music")}
          />
        </View>

        <View class="flex-row items-center gap-2">
          <View class="min-w-0 flex-1">
            <Input
              value={keyword()}
              placeholder={t("music.search_placeholder")}
              onChange={({ value }) => keyword.set(value)}
              onSubmit={({ text }) => submit(text)}
              returnKeyType="search"
              class="w-full rounded-full bg-secondary px-4 py-3 text-[15px] text-foreground"
            />
          </View>
          <Button label={t("main.search")} icon="search" variant="primary" onPress={() => submit()} />
        </View>
      </View>

      <If when={sourceCount() === 0}>
        <View class="flex-1 items-center justify-center">
          <Empty icon="mic" title={t("music.no_sources")} description={t("music.no_sources_hint")}>
            <Button label={t("music.manage_sources")} variant="primary" onPress={() => openSettingsSection("music")} />
          </Empty>
        </View>
      </If>

      <If when={sourceCount() > 0 && query().trim() === ""}>
        <Scroll class="flex-1">
          <View class={`flex-col ${GAP.compact} ${gutterX()} py-3`}>
            <Card padded>
              <View class={`flex-col ${GAP.compact}`}>
                <Text class="text-[15px] font-semibold text-foreground">{t("music.search_hint_title")}</Text>
                <Text class="text-[13px] text-muted-foreground">{t("music.search_hint")}</Text>
              </View>
            </Card>
          </View>
          <TabBarSpacer />
        </Scroll>
      </If>

      <If when={sourceCount() > 0 && query().trim() !== ""}>
        <If when={state().loading && state().items.length === 0}>
          <View class="flex-1 items-center justify-center gap-3">
            <Spinner size="md" tone="muted" />
            <Text class="text-[15px] text-muted-foreground">{t("music.loading")}</Text>
          </View>
        </If>

        <If when={!state().loading && state().error !== null && state().items.length === 0}>
          <View class="flex-1 items-center justify-center">
            <Empty icon="alert" title={t("music.failed")} description={state().error ?? undefined}>
              <Button label={t("common.retry")} variant="secondary" onPress={() => void runSearch(query())} />
            </Empty>
          </View>
        </If>

        <If when={state().loaded && !state().loading && state().error === null && state().items.length === 0}>
          <View class="flex-1 items-center justify-center">
            <Empty icon="mic" title={t("music.no_results")} description={query()} />
          </View>
        </If>

        <If when={state().items.length > 0}>
          <View class={`flex-row items-center justify-between ${gutterX()} pb-1`}>
            <Text class="text-[15px] font-semibold text-muted-foreground">{t("music.results")}</Text>
            <Text class="text-[12px] text-muted-foreground">{t("common.count", { count: state().items.length })}</Text>
          </View>
          <If when={notice() !== null}>
            {(text) => <Text class={`px-4 pb-1 text-[12px] text-destructive`}>{text()}</Text>}
          </If>
          <Scroll class="flex-1">
            <View class={`flex-col ${GAP.compact} ${gutterX()} pb-4`}>
              <Each of={state().items} key={(entry, index) => `${entry.source.id}:${entry.item.id}:${index}`}>
                {(entry, index) => {
                  const key = () => `${entry().source.id}:${entry().item.id}`;
                  return (
                    <View class="rounded-xl">
                      <Card padded>
                        <View class="flex-row items-center gap-3">
                          <If
                            when={entry().item.artwork ?? null}
                            else={
                              <View class="size-14 items-center justify-center rounded-xl bg-secondary">
                                <Icon name="mic" size="md" tone="muted" />
                              </View>
                            }
                          >
                            {(src) => (
                              <View class="size-14 items-center justify-center overflow-hidden rounded-xl bg-secondary">
                                <AppImage
                                  src={src()}
                                  class="size-full"
                                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                />
                              </View>
                            )}
                          </If>
                          <View class="min-w-0 flex-1 flex-col gap-0.5">
                            <Text class="text-[16px] font-semibold text-foreground line-clamp-1">
                              {entry().item.title}
                            </Text>
                            <Text class="text-[13px] text-muted-foreground line-clamp-1">
                              {entry().item.artist ?? t("music.unknown_artist")}
                              {entry().item.album ? ` · ${entry().item.album}` : ""}
                            </Text>
                            <Text class="text-[12px] text-muted-foreground line-clamp-1">
                              {entry().sourceName}
                              {entry().item.duration ? ` · ${formatDuration(entry().item.duration)}` : ""}
                            </Text>
                          </View>
                          <View class="flex-col items-stretch gap-1.5">
                            <Button
                              label={t("music.play")}
                              icon="play"
                              size="sm"
                              variant="primary"
                              onPress={() => playList(state().items, index())}
                            />
                            <Button
                              label={matchingId() === key() ? t("music.matching") : t("music.match_source")}
                              icon="refresh"
                              size="sm"
                              variant="secondary"
                              busy={matchingId() === key()}
                              onPress={() => void matchAndPlay(entry())}
                            />
                          </View>
                        </View>
                      </Card>
                    </View>
                  );
                }}
              </Each>
            </View>
            <TabBarSpacer />
          </Scroll>
        </If>
      </If>
    </View>
  );
}
