// 播放页: wraps the native `ntv.player` component, resolves the episode's playback URL (Sources.resolve when
// needed), shows a minimal control bar (play/pause, seek ±10s, prev/next, playlist) and writes watch history.
import { computed, effect, lifecycle, List, resource, signal, Text, untracked, View, type NativeComponentRef } from "nsh";
import type { MediaSubtitle, PlayMedia } from "ntv-player";
import type { Resolved } from "ntv-native";
import { AppImage } from "../../components/AppImage";
import { NativePlayer } from "../../components/NativePlayer";
import { Button, Empty, formFactor, GAP, IconButton, Page, Pressable, Spinner } from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import { findHistory, recordHistory, resumePosition } from "../../core/playback/history";
import { isMagnetUrl, openMagnetStream, stopMagnetStream } from "../../core/playback/torrent";
import {
  playbackSession,
  selectPlaybackIndex,
  type PlayItem,
  type PlaybackSession,
} from "../../core/playback/session";
import { listPlugins, resolveSourceUrl } from "../../core/plugins";
import { findPlaybackSource } from "../../core/sources";
import { nav, rootStack } from "../../router";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function PlayerPage() {
  const session = (): PlaybackSession | null => playbackSession();
  let activeTorrentHandle: string | null = null;
  const stopTorrent = () => {
    const handleId = activeTorrentHandle;
    activeTorrentHandle = null;
    if (handleId) void stopMagnetStream(handleId).catch(() => {});
  };
  effect(() => () => {
    savePosition();
    stopTorrent();
  });
  const item = (): PlayItem | null => {
    const current = session();
    return current ? current.items[current.index] ?? null : null;
  };

  const playback = resource(
    () => {
      const current = session();
      const currentItem = item();
      return current && currentItem ? `${current.pluginId}:${current.mediaId}:${current.index}:${currentItem.episodeUrl}` : null;
    },
    async (_key, info) => {
      const current = untracked(session);
      const currentItem = untracked(item);
      if (!current || !currentItem) return null;
      const plugin = listPlugins(uiLanguage()).find((entry) => entry.id === currentItem.pluginId) ?? null;
      const source = findPlaybackSource(currentItem.sourceId);
      let resolved: Resolved | null = null;
      if (currentItem.resolve) {
        if (!plugin || !source) throw new Error(t("episodes.resolve_failed"));
        resolved = await resolveSourceUrl(plugin, source.config, currentItem.episodeUrl, info.signal);
      }
      let url = resolved?.url ?? currentItem.episodeUrl;
      if (!url) throw new Error(t("episodes.resolve_failed"));
      stopTorrent();
      if (isMagnetUrl(url)) {
        const stream = await openMagnetStream(url, info.signal);
        activeTorrentHandle = stream.handleId;
        url = stream.url;
      }
      const subtitles: MediaSubtitle[] = (resolved?.subtitles ?? currentItem.subtitles).map((sub) => ({
        url: sub.url,
        name: sub.name ?? null,
        language: sub.language ?? null,
        format: sub.format,
        headers: null,
        isolateHeaders: false,
      }));
      const media: PlayMedia = {
        url,
        headers: resolved?.headers ?? currentItem.headers ?? {},
        key: currentItem.key ?? `${currentItem.sourceId}:${currentItem.episodeUrl}`,
        connections: resolved?.connections ?? currentItem.connections,
        renewable: currentItem.resolve,
        expiresAt: resolved?.expiresAt ?? null,
        subtitles,
        live: currentItem.live ?? false,
      };
      const history = untracked(() => findHistory(`${current.pluginId}:${current.mediaId}`));
      const resumeAt = resumePosition(history, currentItem.episodeName);
      return { media, session: current, item: currentItem, resumeAt };
    },
  );

  const compact = () => formFactor() === "phone";
  const tv = () => formFactor() === "tv";
  const meta = () => {
    const media = session()?.media;
    if (!media) return "";
    const rating = typeof media.rating === "number" ? media.rating.toFixed(1) : null;
    return [media.year, rating].filter(Boolean).join(" · ");
  };
  const paused = signal(false);
  const showPlaylist = signal(false);
  const muted = signal(false);
  const rates = [0.75, 1, 1.25, 1.5, 2];
  const rateIndex = signal(1);
  const rate = () => rates[rateIndex()] ?? 1;
  const rateLabel = () => rate().toFixed(2).replace(/\.?0+$/, "");
  const applyRate = () => playerRef?.command("rate", rate());
  const cycleRate = () => {
    const next = (rateIndex() + 1) % rates.length;
    rateIndex.set(next);
    playerRef?.command("rate", rates[next] ?? 1);
  };
  const buffering = signal(false);
  const error = signal<string | null>(null);
  let fallbacking = false;
  /** A history-replayed URL that fails falls back to normal playback-source matching. */
  const fallbackToMatching = () => {
    if (fallbacking) return;
    const fallback = session()?.fallback;
    if (!fallback) return;
    fallbacking = true;
    error.set(null);
    rootStack.replace({
      name: "episodes",
      pluginId: fallback.pluginId,
      mediaId: fallback.mediaId,
      title: fallback.title,
      hints: fallback.hints,
    });
  };
  effect(() => {
    if (playback.error() === undefined || playback() || !session()?.fallback) return;
    // Defer navigation out of the reactive effect so the route change runs as a normal update.
    const timer = setTimeout(() => fallbackToMatching(), 0);
    return () => clearTimeout(timer);
  });
  const currentTime = signal(0);
  const duration = signal(0);
  let playerRef: NativeComponentRef | undefined;
  let lastHistorySave = 0;
  const background = signal(false);
  const wasPlaying = signal(true);
  let resumeKey: string | null = null;
  let resumeTarget = 0;
  let resumeWaiting = 0;
  let resumeDeadline = 0;
  let manualResume: number | null = null;

  const playbackKey = (): string | null => {
    const current = playback();
    if (!current) return null;
    return `${current.session.pluginId}:${current.session.mediaId}:${current.item.episodeUrl}`;
  };

  /** Picks the resume position for a newly opened media key (history on first open, saved time after background). */
  const ensureResumeTarget = () => {
    const current = playback();
    const key = playbackKey();
    if (!current || !key || resumeKey === key) return;
    resumeKey = key;
    resumeTarget = manualResume ?? current.resumeAt ?? 0;
    manualResume = null;
    resumeWaiting = 0;
  };

  const applyResume = () => {
    const current = playback();
    if (!current) return;
    ensureResumeTarget();
    if (resumeWaiting > 0 || resumeTarget <= 0.5) return;
    resumeWaiting = resumeTarget;
    resumeDeadline = Date.now() + 3000;
    playerRef?.command("seek", resumeTarget);
    currentTime.set(resumeTarget);
    lastHistorySave = resumeTarget;
  };

  const savePosition = () => {
    const time = currentTime();
    const total = duration();
    if (time > 0 || total > 0) saveHistory(time, total);
  };

  effect(() => {
    const state = lifecycle();
    if (state === "background") {
      if (background()) return;
      wasPlaying.set(!paused());
      savePosition();
      background.set(true);
      return;
    }
    if (state === "active" && background()) {
      manualResume = currentTime() > 0 ? currentTime() : null;
      resumeKey = null;
      resumeWaiting = 0;
      background.set(false);
      paused.set(!wasPlaying());
      buffering.set(true);
      error.set(null);
    }
  });

  const progressPercent = () => {
    const total = duration();
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, (currentTime() / total) * 100));
  };

  const saveHistory = (time: number, total: number) => {
    const current = session();
    const currentItem = item();
    if (!current || !currentItem) return;
    recordHistory({
      key: `${current.pluginId}:${current.mediaId}`,
      pluginId: current.pluginId,
      mediaId: current.mediaId,
      title: current.title,
      poster: current.media.poster ?? null,
      backdrop: current.media.backdrop ?? current.media.poster ?? null,
      episodeName: currentItem.episodeName,
      progress: time,
      duration: total,
      playback: { ...currentItem },
    });
    lastHistorySave = time;
  };

  const togglePause = () => paused.set(!paused());
  const seekBy = (offset: number) => {
    const next = Math.max(0, currentTime() + offset);
    playerRef?.command("seek", next);
    currentTime.set(next);
  };
  const switchTo = (index: number) => {
    selectPlaybackIndex(index);
    paused.set(false);
    buffering.set(true);
    error.set(null);
    currentTime.set(0);
    duration.set(0);
    lastHistorySave = 0;
    resumeKey = null;
    resumeTarget = 0;
    resumeWaiting = 0;
    manualResume = null;
  };
  const nextEpisode = () => {
    const current = session();
    if (current && current.index + 1 < current.items.length) switchTo(current.index + 1);
  };
  const prevEpisode = () => {
    const current = session();
    if (current && current.index > 0) switchTo(current.index - 1);
  };
  const handleProgress = (event: { currentTime: number; duration: number }) => {
    duration.set(event.duration);
    if (playbackKey() && resumeKey !== playbackKey()) applyResume();
    if (resumeWaiting > 0 && event.currentTime < resumeWaiting - 2) {
      if (Date.now() < resumeDeadline) return;
      resumeWaiting = 0;
    } else if (resumeWaiting > 0) {
      resumeWaiting = 0;
    }
    currentTime.set(event.currentTime);
    if (lastHistorySave === 0 || Math.abs(event.currentTime - lastHistorySave) >= 5 || event.currentTime < lastHistorySave) {
      saveHistory(event.currentTime, event.duration);
    }
  };
  const handleEnd = () => {
    if (background()) return;
    const current = session();
    if (current && current.index + 1 < current.items.length) {
      switchTo(current.index + 1);
    } else {
      paused.set(true);
      saveHistory(duration(), duration());
    }
  };
  const leave = () => {
    savePosition();
    nav.pop();
  };

  return (
    <Page title={session()?.title ?? t("playback.playing")} bar="none" popOnBack>
      <View class="flex-1 bg-player">
        <If
          when={session() !== null}
          else={
            <View class="flex-1 items-center justify-center">
              <Empty icon="film" title={t("playback.empty")}>
                <Button label={t("common.back")} variant="secondary" onPress={() => nav.pop()} />
              </Empty>
            </View>
          }
        >
          {/* NativePlayer is mounted immediately (without media) so libmpv/D3D initialization overlaps
              URL resolution; the preparing overlay hides the empty surface until media is ready. */}
          <If
            when={!background()}
            else={
              <View class="flex-1 items-center justify-center">
                <Spinner size="lg" tone="foreground" />
              </View>
            }
          >
            <NativePlayer
              ref={(node) => {
                playerRef = node;
              }}
              media={playback()?.media}
              paused={paused()}
              muted={muted()}
              rate={rate()}
              resizeMode="fit"
              onLoad={() => {
                applyResume();
                applyRate();
              }}
              onProgress={handleProgress}
              onBuffer={({ isBuffering }) => buffering.set(isBuffering)}
              onEnd={handleEnd}
              onError={({ message, code }) => {
                if (background()) return;
                if (session()?.fallback) {
                  fallbackToMatching();
                  return;
                }
                error.set(message ?? code ?? t("common.failed"));
              }}
              class="flex-1"
            />
          </If>

          {/* preparing / resolving */}
          <If when={playback.loading() && !playback()}>
            <View class="absolute inset-0 items-center justify-center">
              <If when={session()?.media.backdrop ?? session()?.media.poster ?? null}>
                {(src) => <AppImage src={src()} style={{ objectFit: "cover" }} class="absolute inset-0 w-full h-full" />}
              </If>
              <View class="absolute inset-0" style={{ backgroundColor: "rgba(0,0,0,0.68)" }} />
              <View class="relative items-center gap-3 px-6">
                <Spinner size="lg" tone="foreground" />
                <Text class="text-[20px] font-bold text-foreground">{session()?.title ?? ""}</Text>
                <If when={item()?.episodeName ?? null}>
                  {(name) => <Text class="text-[14px] text-muted-foreground">{name()}</Text>}
                </If>
                <Text class="text-[13px] text-muted-foreground">{t("playback.resolving")}</Text>
              </View>
            </View>
          </If>

          {/* resolve error */}
          <If when={playback.error() !== undefined && !playback()}>
            <View class="flex-1 items-center justify-center">
              <Empty icon="alert" title={t("playback.error", { reason: errorMessage(playback.error()) })}>
                <Button label={t("common.retry")} variant="secondary" onPress={() => playback.refetch()} />
                <Button label={t("common.back")} variant="ghost" onPress={() => nav.pop()} />
              </Empty>
            </View>
          </If>

          <If when={playback() !== null && playback() !== undefined}>
            {() => (
              <>
                {/* status overlays */}
                <If when={buffering() && !error()}>
                  <View class="absolute inset-0 items-center justify-center" style={{ pointerEvents: "none" }}>
                    <Spinner size="lg" tone="foreground" />
                  </View>
                </If>
                <If when={error()}>
                  {(message) => (
                    <View class="absolute inset-0 items-center justify-center bg-scrim">
                      <Text class="text-[18px] font-semibold text-scrim-foreground">
                        {t("playback.error", { reason: message() })}
                      </Text>
                    </View>
                  )}
                </If>

                {/* top chrome */}
                <View
                  class="absolute inset-x-0 top-0 h-32"
                  style={{ backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.86) 0%, rgba(0,0,0,0) 100%)", pointerEvents: "none" }}
                />
                <View class={`absolute inset-x-0 top-0 flex-row items-center gap-3 ${compact() ? "px-4 pt-3" : "px-6 pt-4"}`}>
                  <IconButton icon="back" label={t("common.back")} variant="scrim" size={compact() ? "sm" : "md"} onPress={leave} />
                  <View class="min-w-0 flex-1 flex-col gap-0.5">
                    <Text class={`${compact() ? "text-[16px]" : "text-[20px]"} font-bold text-foreground line-clamp-1`}>
                      {session()?.title ?? ""}
                    </Text>
                    <View class="flex-row items-center gap-2">
                      <If when={item()?.episodeName ?? null}>
                        {(name) => <Text class="text-[12px] text-muted-foreground line-clamp-1">{name()}</Text>}
                      </If>
                      <If when={meta() || null}>
                        {(text) => <Text class="text-[12px] text-muted-foreground line-clamp-1">· {text()}</Text>}
                      </If>
                    </View>
                  </View>
                  <IconButton icon="list" label={t("playback.playlist")} variant="scrim" size={compact() ? "sm" : "md"} onPress={() => showPlaylist.set(true)} />
                </View>

                {/* bottom controls */}
                <View
                  class={`absolute inset-x-0 bottom-0 flex-col ${compact() ? "gap-1.5 px-4 pb-3 pt-8" : "gap-2.5 px-6 pb-5 pt-12"}`}
                  style={{ backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.52) 38%, rgba(0,0,0,0.95) 100%)" }}
                >
                  <If when={!compact()}>
                    <View class="flex-row items-center gap-2">
                      <View class="rounded-full bg-primary px-2.5 py-0.5">
                        <Text class="text-[11px] font-bold text-primary-foreground">{t("playback.playing")}</Text>
                      </View>
                      <Text class="text-[16px] font-bold text-foreground line-clamp-1">
                        {item()?.episodeName ?? session()?.title ?? ""}
                      </Text>
                    </View>
                  </If>
                  <View class="flex-row items-center gap-3">
                    <Text class="text-[12px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                      {formatTime(currentTime())}
                    </Text>
                    <View class="min-w-0 flex-1 h-1.5 rounded-full bg-foreground/20 overflow-hidden">
                      <View class="h-full rounded-full bg-primary" style={{ width: `${progressPercent()}%` }} />
                    </View>
                    <Text class="text-[12px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                      {formatTime(duration())}
                    </Text>
                  </View>
                  <View class={`flex-row items-center ${compact() ? "justify-center gap-2" : "justify-between gap-3"}`}>
                    <If when={!compact()}>
                      <View class="flex-row items-center gap-2">
                        <IconButton
                          icon="volume"
                          label={muted() ? t("playback.unmute") : t("playback.mute")}
                          variant="scrim"
                          onPress={() => muted.set(!muted())}
                        />
                        <Button
                          label={t("playback.speed_value", { rate: rateLabel() })}
                          size="sm"
                          variant="secondary"
                          onPress={cycleRate}
                        />
                      </View>
                    </If>
                    <View class="flex-row items-center justify-center gap-2">
                      <IconButton icon="skip-back" label={t("playback.prev")} variant="scrim" size={compact() ? "sm" : "md"} onPress={prevEpisode} />
                      <Button label="-10s" size="sm" variant="secondary" onPress={() => seekBy(-10)} />
                      <IconButton
                        icon={paused() ? "play" : "pause"}
                        label={paused() ? t("playback.resume") : t("playback.pause")}
                        variant="glass"
                        size="lg"
                        tone="on-primary"
                        class="bg-primary hover:bg-primary/90 active:bg-primary/80"
                        onPress={togglePause}
                      />
                      <Button label="+10s" size="sm" variant="secondary" onPress={() => seekBy(10)} />
                      <IconButton icon="skip-forward" label={t("playback.next")} variant="scrim" size={compact() ? "sm" : "md"} onPress={nextEpisode} />
                    </View>
                    <If when={!compact()}>
                      <View class="flex-row items-center gap-2">
                        <If when={tv()}>
                          <IconButton icon="list" label={t("playback.playlist")} variant="scrim" onPress={() => showPlaylist.set(true)} />
                        </If>
                      </View>
                    </If>
                  </View>
                  <If when={compact()}>
                    <View class="flex-row items-center justify-between pt-1">
                      <View class="flex-row items-center gap-2">
                        <IconButton
                          icon="volume"
                          label={muted() ? t("playback.unmute") : t("playback.mute")}
                          variant="scrim"
                          size="sm"
                          onPress={() => muted.set(!muted())}
                        />
                        <Button
                          label={t("playback.speed_value", { rate: rateLabel() })}
                          size="sm"
                          variant="secondary"
                          onPress={cycleRate}
                        />
                      </View>
                      <Text class="text-[11px] text-muted-foreground line-clamp-1">{item()?.episodeName ?? ""}</Text>
                    </View>
                  </If>
                </View>

                {/* Playlist drawer: stays inside the player so opening it never unmounts or pauses NativePlayer. */}
                <If when={showPlaylist() && session() !== null}>
                  {() => {
                    const s = () => session()!;
                    const side = () => formFactor() === "tv" || formFactor() === "desktop";
                    return (
                      <View class={`absolute inset-0 ${side() ? "flex-row" : "flex-col justify-end"} bg-scrim`}>
                        <Pressable class="flex-1" onPress={() => showPlaylist.set(false)} accessibilityLabel={t("common.close")}>
                          <View class="flex-1" />
                        </Pressable>
                        <View
                          class={`bg-background ${side() ? "h-full w-[420px] border-l border-border" : "max-h-[72%] w-full rounded-t-2xl border-t border-border"}`}
                        >
                          <View class="flex-row items-center justify-between border-b border-border px-5 py-4">
                            <View class="min-w-0 flex-1 flex-col gap-0.5">
                              <Text class="text-[18px] font-bold text-foreground">{t("playback.list_title")}</Text>
                              <Text class="text-[12px] text-muted-foreground line-clamp-1">
                                {s().title} · {t("playback.list_count", { count: s().items.length })}
                              </Text>
                            </View>
                            <IconButton icon="close" label={t("common.close")} variant="ghost" onPress={() => showPlaylist.set(false)} />
                          </View>
                          <List
                            class="flex-1"
                            each={s().items}
                            keyExtractor={(item, index) => `${index}:${item.episodeUrl}`}
                            estimatedItemSize={62}
                            contentStyle={{ padding: 12, rowGap: 4 }}
                          >
                            {(item, index) => (
                              <Pressable
                                onPress={() => {
                                  switchTo(index());
                                  showPlaylist.set(false);
                                }}
                                accessibilityLabel={item().episodeName}
                                class={`rounded-xl ${index() === s().index ? "bg-primary/10" : ""}`}
                              >
                                <View class="flex-row items-center gap-3 px-3 py-2.5">
                                  <Text class="w-7 text-[13px] font-bold text-muted-foreground">
                                    {String(index() + 1).padStart(2, "0")}
                                  </Text>
                                  <View class="min-w-0 flex-1 flex-col">
                                    <Text class="text-[15px] font-semibold text-foreground line-clamp-1">
                                      {item().episodeName}
                                    </Text>
                                    <Text class="text-[12px] text-muted-foreground line-clamp-1">
                                      {item().sourceName} · {item().lineName}
                                    </Text>
                                  </View>
                                  <If when={index() === s().index}>
                                    <Text class="text-[12px] font-bold text-primary">{t("playback.now")}</Text>
                                  </If>
                                </View>
                              </Pressable>
                            )}
                          </List>
                        </View>
                      </View>
                    );
                  }}
                </If>
              </>
            )}
          </If>
        </If>
      </View>
    </Page>
  );
}
