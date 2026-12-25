// 播放页: wraps the native `ntv.player` component, resolves the episode's playback URL (Sources.resolve when
// needed), shows a minimal control bar (play/pause, seek ±10s, prev/next, playlist) and writes watch history.
import { computed, effect, resource, signal, Text, untracked, View, type NativeComponentRef } from "nsh";
import type { MediaSubtitle, PlayMedia } from "ntv-player";
import type { Resolved } from "ntv-native";
import { NativePlayer } from "../../components/NativePlayer";
import { Button, Empty, IconButton, Page, Spinner } from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import { recordHistory } from "../../core/playback/history";
import { isMagnetUrl, openMagnetStream, stopMagnetStream } from "../../core/playback/torrent";
import {
  playbackSession,
  selectPlaybackIndex,
  type PlayItem,
  type PlaybackSession,
} from "../../core/playback/session";
import { listPlugins, resolveSourceUrl } from "../../core/plugins";
import { findPlaybackSource } from "../../core/sources";
import { nav } from "../../router";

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
  effect(() => () => stopTorrent());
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
      };
      return { media, session: current, item: currentItem };
    },
  );

  const paused = signal(false);
  const buffering = signal(false);
  const error = signal<string | null>(null);
  const currentTime = signal(0);
  const duration = signal(0);
  let playerRef: NativeComponentRef | undefined;
  let lastHistorySave = 0;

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
    currentTime.set(event.currentTime);
    duration.set(event.duration);
    if (lastHistorySave === 0 || Math.abs(event.currentTime - lastHistorySave) >= 5 || event.currentTime < lastHistorySave) {
      saveHistory(event.currentTime, event.duration);
    }
  };
  const handleEnd = () => {
    const current = session();
    if (current && current.index + 1 < current.items.length) {
      switchTo(current.index + 1);
    } else {
      paused.set(true);
      saveHistory(duration(), duration());
    }
  };
  const leave = () => {
    saveHistory(currentTime(), duration());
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
          {/* resolving */}
          <If when={playback.loading() && !playback()}>
            <View class="flex-1 items-center justify-center gap-3">
              <Spinner size="md" tone="muted" />
              <Text class="text-[15px] text-muted-foreground">{t("playback.resolving")}</Text>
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
                <NativePlayer
                  ref={(node) => {
                    playerRef = node;
                  }}
                  media={playback()?.media}
                  paused={paused()}
                  resizeMode="fit"
                  onProgress={handleProgress}
                  onBuffer={({ isBuffering }) => buffering.set(isBuffering)}
                  onEnd={handleEnd}
                  onError={({ message, code }) => error.set(message ?? code ?? t("common.failed"))}
                  class="flex-1"
                />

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

                {/* top bar */}
                <View class="absolute inset-x-0 top-0 flex-row items-center gap-3 px-6 pt-4">
                  <IconButton icon="back" label={t("common.back")} variant="scrim" onPress={leave} />
                  <View class="min-w-0 flex-1 flex-col">
                    <Text class="text-[20px] font-bold text-foreground line-clamp-1">{session()?.title ?? ""}</Text>
                    <If when={item()?.episodeName ?? null}>
                      {(name) => <Text class="text-[13px] text-muted-foreground line-clamp-1">{name()}</Text>}
                    </If>
                  </View>
                  <IconButton icon="list" label={t("playback.playlist")} variant="scrim" onPress={() => nav.openPlaylist()} />
                </View>

                {/* bottom controls */}
                <View
                  class="absolute inset-x-0 bottom-0 flex-col gap-2 px-6 pb-5 pt-8"
                  style={{ backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.78) 100%)" }}
                >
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
                  <View class="flex-row items-center justify-center gap-3">
                    <IconButton icon="skip-back" label={t("playback.prev")} variant="scrim" onPress={prevEpisode} />
                    <Button label="-10s" size="sm" variant="secondary" onPress={() => seekBy(-10)} />
                    <IconButton
                      icon={paused() ? "play" : "pause"}
                      label={paused() ? t("playback.resume") : t("playback.pause")}
                      variant="glass"
                      size="lg"
                      onPress={togglePause}
                    />
                    <Button label="+10s" size="sm" variant="secondary" onPress={() => seekBy(10)} />
                    <IconButton icon="skip-forward" label={t("playback.next")} variant="scrim" onPress={nextEpisode} />
                  </View>
                </View>
              </>
            )}
          </If>
        </If>
      </View>
    </Page>
  );
}
