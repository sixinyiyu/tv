// 音频播放页: native audio playback with an ambient cover backdrop, synced/word-level lyrics,
// an immersive full-screen lyric stage, playback modes, quality selection and a queue drawer.
import { computed, List, resource, signal, Text, untracked, View, type NativeComponentRef } from "nsh";
import { Slider } from "nsh/base";
import type { PlayMedia } from "ntv-player";
import { AppImage } from "../../components/AppImage";
import { NativePlayer } from "../../components/NativePlayer";
import {
  Button,
  Empty,
  gutterX,
  IconButton,
  type IconName,
  Page,
  Pressable,
  Spinner,
  wideLayout,
} from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import {
  MUSIC_PLAYBACK_MODES,
  MUSIC_QUALITIES,
  findMusicSource,
  musicMediaSource,
  musicPluginOf,
  musicPlaybackModePref,
  musicQualityPref,
  nextMusicIndex,
  onlineLyricsPref,
  parseLyrics,
  previousMusicIndex,
  resolveMusicLyrics,
  setMusicPlaybackModePref,
  setMusicQualityPref,
  type MusicPlaybackMode,
  type MusicQuality,
} from "../../core/music";
import { musicSession, selectMusicIndex, type MusicPlayItem } from "../../core/music/session";
import { listPlugins } from "../../core/plugins";
import { nav } from "../../router";
import { ImmersiveLyrics, MusicLyricsPanel } from "./MusicLyrics";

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

function qualityLabel(quality: MusicQuality): string {
  switch (quality) {
    case "low":
      return t("music.quality_low");
    case "high":
      return t("music.quality_high");
    case "super":
      return t("music.quality_super");
    default:
      return t("music.quality_standard");
  }
}

function modeLabel(mode: MusicPlaybackMode): string {
  switch (mode) {
    case "repeat-one":
      return t("music.mode_repeat_one");
    case "shuffle":
      return t("music.mode_shuffle");
    default:
      return t("music.mode_sequential");
  }
}

function modeIcon(mode: MusicPlaybackMode): IconName {
  if (mode === "repeat-one") return "repeat-one";
  if (mode === "shuffle") return "shuffle";
  return "repeat";
}

function Artwork(props: { src: string | null; large?: boolean }) {
  return (
    <View
      class={`${props.large ? "size-[260px]" : "size-[168px]"} items-center justify-center overflow-hidden rounded-2xl bg-scrim-foreground/10`}
    >
      <If when={props.src} else={<Text class="text-[64px] text-scrim-foreground/25">♪</Text>}>
        {(src) => (
          <AppImage
            src={src()}
            class="size-full rounded-2xl"
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        )}
      </If>
    </View>
  );
}

function TrackMeta(props: { title: string; artist: string; album: string; sourceName: string; large?: boolean }) {
  return (
    <View class="w-full flex-col items-center gap-1 px-2">
      <Text
        class={`${props.large ? "text-[28px]" : "text-[21px]"} font-bold text-scrim-foreground text-center line-clamp-2`}
      >
        {props.title}
      </Text>
      <If when={props.artist}>
        {(artist) => (
          <Text class={`${props.large ? "text-[16px]" : "text-[14px]"} text-scrim-foreground/65 text-center line-clamp-1`}>
            {artist()}
          </Text>
        )}
      </If>
      <If when={props.album}>
        {(album) => (
          <Text class="text-[12px] text-scrim-foreground/40 text-center line-clamp-1">{album()}</Text>
        )}
      </If>
      <If when={props.sourceName}>
        {(name) => <Text class="text-[12px] text-scrim-foreground/35 text-center line-clamp-1">{name()}</Text>}
      </If>
    </View>
  );
}

function ProgressBar(props: { time: number; duration: number; onSeek: (seconds: number) => void }) {
  const max = () => (props.duration > 0 ? props.duration : 1);
  const value = () => Math.min(props.time, max());
  return (
    <View class="w-full flex-col gap-1">
      <Slider
        value={value()}
        min={0}
        max={max()}
        step={1}
        disabled={props.duration <= 0}
        onChangeEnd={({ value: next }) => {
          if (typeof next === "number") props.onSeek(next);
        }}
        accessibilityLabel={t("music.progress")}
        trackClass="h-6 justify-center"
        indicatorClass="h-1.5 rounded-full bg-scrim-foreground/25"
        rangeClass="rounded-full bg-primary"
        thumbClass="size-4 rounded-full bg-scrim-foreground"
        class="w-full"
      />
      <View class="flex-row items-center justify-between">
        <Text class="text-[12px] text-scrim-foreground/55" style={{ fontVariant: ["tabular-nums"] }}>
          {formatTime(props.time)}
        </Text>
        <Text class="text-[12px] text-scrim-foreground/55" style={{ fontVariant: ["tabular-nums"] }}>
          {formatTime(props.duration)}
        </Text>
      </View>
    </View>
  );
}

function Transport(props: {
  paused: boolean;
  canPrev: boolean;
  canNext: boolean;
  compact: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggle: () => void;
  onSeekBy: (seconds: number) => void;
}) {
  return (
    <View class="flex-row items-center justify-center gap-2">
      <IconButton
        icon="skip-back"
        label={t("music.previous")}
        variant="scrim"
        size={props.compact ? "sm" : "md"}
        disabled={!props.canPrev}
        onPress={props.onPrev}
      />
      <Button label={t("music.back_10")} size="sm" variant="secondary" onPress={() => props.onSeekBy(-10)} />
      <IconButton
        icon={props.paused ? "play" : "pause"}
        label={props.paused ? t("music.play") : t("music.pause")}
        variant="glass"
        size={props.compact ? "md" : "lg"}
        tone="on-primary"
        class="bg-primary hover:bg-primary/90 active:bg-primary/80"
        onPress={props.onToggle}
      />
      <Button label={t("music.forward_10")} size="sm" variant="secondary" onPress={() => props.onSeekBy(10)} />
      <IconButton
        icon="skip-forward"
        label={t("music.next")}
        variant="scrim"
        size={props.compact ? "sm" : "md"}
        disabled={!props.canNext}
        onPress={props.onNext}
      />
    </View>
  );
}

export function MusicPlayerPage() {
  const session = () => musicSession();
  const item = (): MusicPlayItem | null => {
    const current = session();
    return current ? current.items[current.index] ?? null : null;
  };
  const wide = () => wideLayout();
  const quality = () => musicQualityPref();
  const mode = () => musicPlaybackModePref();
  const onlineLyrics = () => onlineLyricsPref();

  const immersive = signal(false);
  const showQueue = signal(false);
  const replayNonce = signal(0);
  const pendingSeek = signal<number | null>(null);
  const pendingPaused = signal<boolean | null>(null);
  const paused = signal(false);
  const muted = signal(false);
  const currentTime = signal(0);
  const duration = signal(0);
  const error = signal<string | null>(null);
  let playerRef: NativeComponentRef | undefined;

  const playbackKey = () => {
    const current = session();
    const currentItem = item();
    return current && currentItem
      ? `${currentItem.sourceId}:${current.index}:${currentItem.item.id}:${quality()}:${replayNonce()}`
      : null;
  };
  const playback = resource(
    playbackKey,
    async (key, info) => {
      const current = untracked(session);
      const currentItem = untracked(item);
      if (!current || !currentItem) return null;
      const plugins = listPlugins(uiLanguage());
      const source = findMusicSource(currentItem.sourceId);
      const plugin =
        plugins.find((entry) => entry.id === currentItem.pluginId) ??
        (source ? musicPluginOf(source, uiLanguage()) : null);
      if (!plugin) throw new Error(t("music.plugin_missing"));
      const config: Record<string, string> = source?.config ?? {};
      const chosenQuality = untracked(quality);
      const resolved = await musicMediaSource(plugin, config, currentItem.item, chosenQuality, info.signal);
      const media: PlayMedia = {
        url: resolved.url,
        headers: resolved.headers ?? {},
        key: `${currentItem.sourceId}:${currentItem.item.id}:${chosenQuality}:${untracked(replayNonce)}`,
        connections: 1,
        renewable: true,
        expiresAt: resolved.expiresAt ?? null,
        subtitles: [],
        live: false,
      };
      return { key, media, item: currentItem, session: current };
    },
  );
  const activePlayback = computed(() => {
    const entry = playback();
    const key = playbackKey();
    return entry && key !== null && entry.key === key ? entry : null;
  });
  const playbackLoading = () => playbackKey() !== null && activePlayback() === null && playback.error() === undefined;

  const lyricsKey = () => {
    const current = session();
    const currentItem = item();
    return current && currentItem
      ? `${currentItem.sourceId}:${currentItem.item.id}:${onlineLyrics() ? 1 : 0}`
      : null;
  };
  const lyrics = resource(lyricsKey, async (key, info) => {
    const currentItem = untracked(item);
    if (!currentItem) return null;
    const plugins = listPlugins(uiLanguage());
    const source = findMusicSource(currentItem.sourceId);
    const plugin =
      plugins.find((entry) => entry.id === currentItem.pluginId) ??
      (source ? musicPluginOf(source, uiLanguage()) : null);
    if (!plugin) return { key, resolved: null };
    const config: Record<string, string> = source?.config ?? {};
    const resolved = await resolveMusicLyrics(plugin, config, currentItem.item, untracked(onlineLyrics), info.signal);
    return { key, resolved };
  });
  const activeLyrics = computed(() => {
    const entry = lyrics();
    const key = lyricsKey();
    return entry && key !== null && entry.key === key ? entry.resolved : null;
  });

  const parsedLyrics = computed(() => {
    const resolved = activeLyrics();
    if (!resolved) return null;
    return parseLyrics(resolved.rawLrc, resolved.translation, resolved.wordSync);
  });
  const hasSyncedLyrics = () => {
    const parsed = parsedLyrics();
    return Boolean(parsed && parsed.synced && parsed.lines.length > 0);
  };
  const playbackError = () => {
    const own = error();
    if (own) return own;
    const failed = playback.error();
    if (failed !== undefined && activePlayback() === null) return errorMessage(failed);
    return null;
  };

  const switchTo = (index: number) => {
    pendingSeek.set(null);
    pendingPaused.set(null);
    selectMusicIndex(index);
    paused.set(false);
    error.set(null);
    currentTime.set(0);
    duration.set(0);
  };

  const next = () => {
    const current = session();
    if (!current) return;
    const nextIndex = nextMusicIndex(current.index, current.items.length, mode(), false);
    if (nextIndex !== null) switchTo(nextIndex);
  };
  const previous = () => {
    const current = session();
    if (!current) return;
    const prevIndex = previousMusicIndex(current.index);
    if (prevIndex !== null) switchTo(prevIndex);
  };
  const handleEnd = () => {
    const current = session();
    if (!current) return;
    const nextIndex = nextMusicIndex(current.index, current.items.length, mode(), true);
    if (nextIndex === null) {
      paused.set(true);
      currentTime.set(duration());
      return;
    }
    if (nextIndex === current.index) {
      // Repeat-one: re-resolve and reload the same item without touching the queue.
      pendingSeek.set(null);
      replayNonce.update((value) => value + 1);
      return;
    }
    switchTo(nextIndex);
  };
  const seekTo = (value: number) => {
    if (!Number.isFinite(value) || value < 0) return;
    const target = Math.max(0, Math.min(duration() > 0 ? duration() : value, value));
    playerRef?.command("seek", target);
    currentTime.set(target);
  };
  const seekBy = (offset: number) => seekTo(currentTime() + offset);
  const togglePlay = () => paused.set(!paused());

  const cycleQuality = () => {
    const current = quality();
    const index = MUSIC_QUALITIES.indexOf(current);
    const nextQuality = MUSIC_QUALITIES[(index + 1) % MUSIC_QUALITIES.length];
    pendingSeek.set(currentTime() > 0 ? currentTime() : null);
    pendingPaused.set(paused());
    setMusicQualityPref(nextQuality);
  };
  const cycleMode = () => {
    const current = mode();
    const index = MUSIC_PLAYBACK_MODES.indexOf(current);
    setMusicPlaybackModePref(MUSIC_PLAYBACK_MODES[(index + 1) % MUSIC_PLAYBACK_MODES.length]);
  };

  const title = () => item()?.item.title ?? session()?.title ?? "";
  const artist = () => item()?.item.artist ?? "";
  const album = () => item()?.item.album ?? "";
  const sourceName = () => item()?.sourceName ?? "";
  const artwork = () => item()?.item.artwork ?? null;
  const canPrev = () => (session()?.index ?? 0) > 0;
  const canNext = () => {
    const current = session();
    return current ? nextMusicIndex(current.index, current.items.length, mode(), false) !== null : false;
  };

  return (
    <Page
      title={title()}
      bar="none"
      popOnBack={!immersive() && !showQueue()}
      onBackPress={() => {
        if (showQueue()) {
          showQueue.set(false);
          return;
        }
        if (immersive()) {
          immersive.set(false);
          return;
        }
      }}
    >
      <View class="flex-1 flex-col bg-player overflow-hidden">
        {/* Full-bleed blurred cover gives each track its own ambient color without hardcoding one. */}
        <If when={artwork()}>
          {(src) => (
            <View class="absolute inset-0 overflow-hidden" style={{ pointerEvents: "none" }}>
              <AppImage
                src={src()}
                class="absolute inset-0"
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  filter: immersive() ? "blur(72px) saturate(1.35) brightness(0.62)" : "blur(56px) saturate(1.3) brightness(0.7)",
                  opacity: immersive() ? 0.62 : 0.42,
                }}
              />
            </View>
          )}
        </If>
        <View
          class="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(180deg, rgba(0,0,0,0.52) 0%, rgba(0,0,0,0.26) 40%, rgba(0,0,0,0.88) 100%)",
            pointerEvents: "none",
          }}
        />
        <View
          class="absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(90deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.06) 55%, rgba(0,0,0,0.42) 100%)",
            pointerEvents: "none",
          }}
        />

        {/* Audio-only native surface: kept mounted off-screen so libmpv keeps its audio pipeline. */}
        <View class="absolute inset-0" style={{ opacity: 0, pointerEvents: "none" }}>
          <NativePlayer
            ref={(node) => {
              playerRef = node;
            }}
            media={activePlayback()?.media}
            paused={paused()}
            muted={muted()}
            resizeMode="fit"
            onLoad={() => {
              const restorePaused = pendingPaused();
              pendingPaused.set(null);
              paused.set(restorePaused ?? false);
              error.set(null);
              const target = pendingSeek();
              if (target !== null) {
                playerRef?.command("seek", target);
                currentTime.set(target);
                pendingSeek.set(null);
              } else {
                currentTime.set(0);
              }
              duration.set(0);
            }}
            onProgress={({ currentTime: time, duration: total }) => {
              currentTime.set(time);
              if (total > 0) duration.set(total);
            }}
            onEnd={handleEnd}
            onError={({ message, code }) => error.set(message ?? code ?? t("common.failed"))}
            class="flex-1"
          />
        </View>

        <If when={!session()}>
          <View class="flex-1 items-center justify-center">
            <Empty icon="mic" title={t("music.empty")}>
              <Button label={t("common.back")} variant="secondary" onPress={() => nav.pop()} />
            </Empty>
          </View>
        </If>

        <If when={session() !== null}>
          {() => (
            <>
              <View
                class={`flex-row items-center justify-between gap-3 ${gutterX()} ${wide() ? "pt-5 pb-2" : "pt-4 pb-1"}`}
              >
                <View class="min-w-0 flex-1 flex-row items-center gap-2">
                  <IconButton
                    icon={immersive() ? "fullscreen-exit" : "back"}
                    label={immersive() ? t("music.exit_fullscreen") : t("common.back")}
                    variant="scrim"
                    size={wide() ? "md" : "sm"}
                    onPress={() => {
                      if (immersive()) immersive.set(false);
                      else nav.pop();
                    }}
                  />
                  <View class="min-w-0 flex-1 flex-col">
                    <If when={immersive()}>
                      <Text class="text-[15px] font-semibold text-scrim-foreground/85 line-clamp-1">
                        {title()}
                        {artist() ? ` · ${artist()}` : ""}
                      </Text>
                      <Text class="text-[11px] text-scrim-foreground/40 line-clamp-1">{sourceName()}</Text>
                    </If>
                    <If when={!immersive()}>
                      <Text class={`${wide() ? "text-[20px]" : "text-[17px]"} font-bold text-scrim-foreground line-clamp-1`}>
                        {t("music.now_playing")}
                      </Text>
                      <If when={sourceName()}>
                        {(name) => (
                          <Text class="text-[12px] text-scrim-foreground/45 line-clamp-1">{name()}</Text>
                        )}
                      </If>
                    </If>
                  </View>
                </View>
                <View class="flex-row items-center gap-2">
                  <IconButton
                    icon="list"
                    label={t("music.playlist")}
                    variant="scrim"
                    size={wide() ? "md" : "sm"}
                    onPress={() => showQueue.set(true)}
                  />
                  <If when={!immersive()}>
                    <IconButton
                      icon="fullscreen"
                      label={t("music.fullscreen")}
                      variant="scrim"
                      size={wide() ? "md" : "sm"}
                      onPress={() => {
                        showQueue.set(false);
                        immersive.set(true);
                      }}
                    />
                  </If>
                </View>
              </View>

              {/* Normal player: cover + metadata beside synced lyrics on wide screens. */}
              <If when={!immersive()}>
                <View
                  class={`min-h-0 flex-1 ${
                    wide() ? "flex-row items-stretch gap-10 px-12" : "flex-col gap-2 px-4"
                  }`}
                >
                  <If when={wide()}>
                    <View class="w-[38%] max-w-[440px] min-w-[320px] flex-col items-center justify-center gap-5">
                      <Artwork src={artwork()} large />
                      <TrackMeta
                        title={title()}
                        artist={artist()}
                        album={album()}
                        sourceName={sourceName()}
                        large
                      />
                    </View>
                    <View class="min-h-0 flex-1 flex-col py-1">
                      <MusicLyricsPanel
                        loading={lyrics.loading()}
                        lyrics={parsedLyrics()}
                        origin={activeLyrics()?.origin ?? null}
                        time={currentTime()}
                        onSeek={seekTo}
                      />
                    </View>
                  </If>
                  <If when={!wide()}>
                    <View class="w-full flex-col items-center gap-2 pt-1">
                      <Artwork src={artwork()} />
                      <TrackMeta title={title()} artist={artist()} album={album()} sourceName={sourceName()} />
                    </View>
                    <View class="min-h-0 w-full flex-1">
                      <MusicLyricsPanel
                        loading={lyrics.loading()}
                        lyrics={parsedLyrics()}
                        origin={activeLyrics()?.origin ?? null}
                        time={currentTime()}
                        onSeek={seekTo}
                      />
                    </View>
                  </If>
                </View>

                <View class={`${gutterX()} pb-5 pt-2`}>
                  <ProgressBar time={currentTime()} duration={duration()} onSeek={seekTo} />
                  <If when={wide()}>
                    <View class="flex-row items-center justify-between gap-3 pt-2">
                      <View class="w-[220px] flex-row items-center gap-2">
                        <Button
                          label={qualityLabel(quality())}
                          icon="gauge"
                          size="sm"
                          variant="secondary"
                          onPress={cycleQuality}
                        />
                        <Button
                          label={modeLabel(mode())}
                          icon={modeIcon(mode())}
                          size="sm"
                          variant="secondary"
                          onPress={cycleMode}
                        />
                      </View>
                      <View class="flex-1 flex-row items-center justify-center">
                        <Transport
                          paused={paused()}
                          canPrev={canPrev()}
                          canNext={canNext()}
                          compact={false}
                          onPrev={previous}
                          onNext={next}
                          onToggle={togglePlay}
                          onSeekBy={seekBy}
                        />
                      </View>
                      <View class="w-[220px] flex-row items-center justify-end gap-2">
                        <Text class="text-[12px] text-scrim-foreground/40 line-clamp-1">{sourceName()}</Text>
                      </View>
                    </View>
                  </If>
                  <If when={!wide()}>
                    <View class="flex-row items-center justify-between gap-2 pt-1">
                      <Button
                        label={qualityLabel(quality())}
                        icon="gauge"
                        size="sm"
                        variant="secondary"
                        onPress={cycleQuality}
                      />
                      <Button
                        label={modeLabel(mode())}
                        icon={modeIcon(mode())}
                        size="sm"
                        variant="secondary"
                        onPress={cycleMode}
                      />
                    </View>
                    <View class="pt-2">
                      <Transport
                        paused={paused()}
                        canPrev={canPrev()}
                        canNext={canNext()}
                        compact
                        onPrev={previous}
                        onNext={next}
                        onToggle={togglePlay}
                        onSeekBy={seekBy}
                      />
                    </View>
                  </If>
                </View>
              </If>

              {/* Immersive full-screen stage: large centered lyrics, or cover art when there are none. */}
              <If when={immersive()}>
                <View class="min-h-0 flex-1 flex-col">
                  <If when={hasSyncedLyrics() || (lyrics.loading() && !parsedLyrics())}>
                    <ImmersiveLyrics
                      loading={lyrics.loading()}
                      lyrics={parsedLyrics()}
                      time={currentTime()}
                      compact={!wide()}
                    />
                  </If>
                  <If when={!lyrics.loading() && !hasSyncedLyrics()}>
                    <View class="flex-1 items-center justify-center px-8">
                      <View class="flex-col items-center gap-5">
                        <Artwork src={artwork()} large />
                        <TrackMeta
                          title={title()}
                          artist={artist()}
                          album={album()}
                          sourceName={sourceName()}
                          large
                        />
                      </View>
                    </View>
                  </If>
                  <View class={`${gutterX()} pb-5 pt-2`}>
                    <ProgressBar time={currentTime()} duration={duration()} onSeek={seekTo} />
                    <View class="pt-2">
                      <Transport
                        paused={paused()}
                        canPrev={canPrev()}
                        canNext={canNext()}
                        compact={!wide()}
                        onPrev={previous}
                        onNext={next}
                        onToggle={togglePlay}
                        onSeekBy={seekBy}
                      />
                    </View>
                  </View>
                </View>
              </If>
            </>
          )}
        </If>

        {/* resolving / playback error overlays */}
        <If when={playbackLoading()}>
          <View class="absolute inset-0 items-center justify-center" style={{ pointerEvents: "none" }}>
            <View class="flex-row items-center gap-3 rounded-2xl bg-scrim px-5 py-4">
              <Spinner size="md" tone="on-scrim" />
              <Text class="text-[15px] text-scrim-foreground">{t("music.resolving")}</Text>
            </View>
          </View>
        </If>
        <If when={playbackError()}>
          {(reason) => (
            <View class="absolute inset-0 items-center justify-center bg-scrim px-6">
              <View class="w-full max-w-[520px] flex-col items-center gap-3">
                <Text class="text-center text-[16px] font-semibold text-scrim-foreground">
                  {t("music.play_failed", { reason: reason() })}
                </Text>
                <View class="flex-row items-center gap-2">
                  <Button
                    label={t("common.retry")}
                    variant="primary"
                    onPress={() => {
                      error.set(null);
                      playback.refetch();
                    }}
                  />
                  <Button label={t("common.back")} variant="secondary" onPress={() => nav.pop()} />
                </View>
              </View>
            </View>
          )}
        </If>

        {/* Queue drawer: same overlay pattern as the video player so the audio surface stays alive. */}
        <If when={showQueue() && session() !== null}>
          {() => {
            const s = () => session()!;
            const side = () => wide();
            return (
              <View class={`absolute inset-0 ${side() ? "flex-row" : "flex-col justify-end"} bg-scrim`}>
                <Pressable
                  class="flex-1"
                  onPress={() => showQueue.set(false)}
                  accessibilityLabel={t("common.close")}
                >
                  <View class="flex-1" />
                </Pressable>
                <View
                  class={`bg-background ${
                    side()
                      ? "h-full w-[420px] border-l border-border"
                      : "max-h-[72%] w-full rounded-t-2xl border-t border-border"
                  }`}
                >
                  <View class="flex-row items-center justify-between border-b border-border px-5 py-4">
                    <View class="min-w-0 flex-1 flex-col gap-0.5">
                      <Text class="text-[18px] font-bold text-foreground">{t("music.playlist")}</Text>
                      <Text class="text-[12px] text-muted-foreground line-clamp-1">
                        {t("music.playlist_count", { count: s().items.length })}
                      </Text>
                    </View>
                    <IconButton
                      icon="close"
                      label={t("common.close")}
                      variant="ghost"
                      onPress={() => showQueue.set(false)}
                    />
                  </View>
                  <List
                    class="flex-1"
                    each={s().items}
                    keyExtractor={(entry, index) => `${index}:${entry.item.id}`}
                    estimatedItemSize={62}
                    contentStyle={{ padding: 12, rowGap: 4 }}
                  >
                    {(entry, index) => (
                      <Pressable
                        onPress={() => {
                          switchTo(index());
                          showQueue.set(false);
                        }}
                        accessibilityLabel={entry().item.title}
                        class={`rounded-xl ${index() === s().index ? "bg-primary/10" : ""}`}
                      >
                        <View class="flex-row items-center gap-3 px-3 py-2.5">
                          <Text class="w-7 text-[13px] font-bold text-muted-foreground">
                            {String(index() + 1).padStart(2, "0")}
                          </Text>
                          <View class="min-w-0 flex-1 flex-col">
                            <Text class="text-[15px] font-semibold text-foreground line-clamp-1">
                              {entry().item.title}
                            </Text>
                            <Text class="text-[12px] text-muted-foreground line-clamp-1">
                              {entry().item.artist ?? t("music.unknown_artist")}
                              {entry().item.album ? ` · ${entry().item.album}` : ""}
                            </Text>
                          </View>
                          <If when={index() === s().index}>
                            <Text class="text-[12px] font-bold text-primary">{t("music.playing")}</Text>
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
      </View>
    </Page>
  );
}
