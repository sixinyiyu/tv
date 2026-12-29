// Synced lyrics panel (right column on wide screens) and the large centered view used by the
// immersive full-screen player. Word timings from enhanced LRC / LRCLIB highlight word by word.
import { effect, List, Text, View, type ListRef } from "nsh";
import { Pressable, Spinner } from "../../components/ui";
import { transition } from "../../components/ui/motion";
import { t } from "../../core/i18n";
import {
  findActiveLyricLine,
  findActiveLyricWord,
  type LyricLine,
  type ParsedLyrics,
} from "../../core/music";

/** One lyric line, either as a single text run or word-chunk runs that light up with the clock. */
function LyricLineText(props: {
  line: LyricLine | null;
  time: number;
  active: boolean;
  large?: boolean;
  center?: boolean;
  compact?: boolean;
}) {
  const line = () => props.line;
  const words = () => line()?.words ?? [];
  const activeWord = () => (props.active ? findActiveLyricWord(line(), props.time) : -1);
  const size = () => {
    if (props.large) return props.compact ? "text-[30px] leading-[1.3] font-bold" : "text-[40px] leading-[1.25] font-bold";
    if (props.center) return props.compact ? "text-[20px] leading-8 font-semibold" : "text-[28px] leading-10 font-semibold";
    return "text-[20px] leading-8 font-semibold";
  };
  const base = () => {
    if (!props.active) return `${size()} text-scrim-foreground/35`;
    return `${size()} text-scrim-foreground`;
  };
  return (
    <If
      when={words().length > 1}
      else={<Text class={`${base()} ${props.center ? "text-center" : ""}`}>{line()?.text ?? ""}</Text>}
    >
      <View class={`flex-row flex-wrap items-center ${props.center ? "justify-center" : ""}`}>
        <Each of={words()} key={(word, index) => `${index}:${word.time}`}>
          {(word, index) => (
            <Text
              class={`${size()} ${
                !props.active || index() > activeWord() ? "text-scrim-foreground/35" : "text-scrim-foreground"
              }`}
              style={transition("color", "snap")}
            >
              {word().text}
            </Text>
          )}
        </Each>
      </View>
    </If>
  );
}

/** Lyrics list shown beside the cover on wide screens (and under the cover on narrow screens). */
export function MusicLyricsPanel(props: {
  loading: boolean;
  lyrics: ParsedLyrics | null;
  origin: "plugin" | "lrclib" | null;
  time: number;
  onSeek: (seconds: number) => void;
}) {
  const lines = () => props.lyrics?.lines ?? [];
  const synced = () => props.lyrics?.synced ?? false;
  const activeIndex = () => (synced() ? findActiveLyricLine(lines(), props.time) : -1);
  let listRef: ListRef | undefined;

  effect(() => {
    const index = activeIndex();
    if (index >= 0 && listRef) {
      listRef.scrollToIndex({ index, viewPosition: 0.42, animated: true });
    }
  });

  return (
    <View class="min-h-0 flex-1 flex-col">
      <View class="flex-row items-center justify-between px-1 pb-2">
        <Text class="text-[15px] font-semibold text-scrim-foreground/80">{t("music.lyrics")}</Text>
        <If when={props.origin === "lrclib"}>
          <Text class="text-[11px] text-scrim-foreground/35">{t("music.lyrics_lrclib")}</Text>
        </If>
      </View>

      <If when={props.loading && lines().length === 0}>
        <View class="flex-1 items-center justify-center gap-2">
          <Spinner size="sm" tone="on-scrim" />
          <Text class="text-[13px] text-scrim-foreground/45">{t("music.lyrics_loading")}</Text>
        </View>
      </If>

      <If when={!props.loading && lines().length === 0}>
        <View class="flex-1 items-center justify-center px-6">
          <Text class="text-center text-[14px] text-scrim-foreground/40">{t("music.lyrics_empty")}</Text>
        </View>
      </If>

      <If when={lines().length > 0}>
        <List
          ref={(node) => {
            listRef = node;
          }}
          class="flex-1"
          each={lines()}
          keyExtractor={(line, index) => `${index}:${line.time}:${line.text.slice(0, 12)}`}
          estimatedItemSize={68}
          contentStyle={{ paddingVertical: 28, paddingHorizontal: 4, rowGap: 6 }}
        >
          {(line, index) => {
            const active = () => synced() && index() === activeIndex();
            return (
              <Pressable
                onPress={() => {
                  if (synced()) props.onSeek(line().time);
                }}
                accessibilityLabel={line().text}
                class="rounded-xl px-3 py-1.5"
              >
                <View class="flex-col gap-0.5">
                  <LyricLineText line={line()} time={props.time} active={active()} />
                  <If when={line().translation ?? null}>
                    {(translation) => (
                      <Text
                        class={`text-[13px] leading-5 ${
                          active() ? "text-scrim-foreground/70" : "text-scrim-foreground/30"
                        }`}
                      >
                        {translation()}
                      </Text>
                    )}
                  </If>
                </View>
              </Pressable>
            );
          }}
        </List>
      </If>
    </View>
  );
}

/** Large three-line lyric stage for immersive mode; falls back to nothing when no synced lines exist. */
export function ImmersiveLyrics(props: {
  loading: boolean;
  lyrics: ParsedLyrics | null;
  time: number;
  compact: boolean;
}) {
  const lines = () => props.lyrics?.lines ?? [];
  const synced = () => props.lyrics?.synced ?? false;
  const activeIndex = () => (synced() ? findActiveLyricLine(lines(), props.time) : -1);
  const visible = () => {
    const list = lines();
    if (list.length === 0 || !synced()) return [] as { line: LyricLine; index: number }[];
    const center = activeIndex() < 0 ? 0 : activeIndex();
    const start = Math.max(0, center - 1);
    const end = Math.min(list.length, center + 2);
    return list.slice(start, end).map((line, offset) => ({ line, index: start + offset }));
  };

  return (
    <View class="flex-1 items-center justify-center px-8">
      <If when={props.loading && lines().length === 0}>
        <View class="items-center gap-3">
          <Spinner size="lg" tone="on-scrim" />
          <Text class="text-[15px] text-scrim-foreground/45">{t("music.lyrics_loading")}</Text>
        </View>
      </If>
      <If when={!props.loading && lines().length === 0}>
        <Text class="text-center text-[16px] text-scrim-foreground/40">{t("music.lyrics_empty")}</Text>
      </If>
      <If when={visible().length > 0}>
        <View class="w-full max-w-[1100px] flex-col items-center gap-6">
          <Each of={visible()} key={(entry) => `${entry.index}:${entry.line.time}`}>
            {(entry) => {
              const current = () => entry().index === activeIndex();
              const upcoming = () => activeIndex() < 0 && entry().index === 0;
              return (
                <View class="w-full flex-col items-center gap-2">
                  <LyricLineText
                    line={entry().line}
                    time={props.time}
                    active={current()}
                    large={current()}
                    center
                    compact={props.compact}
                  />
                  <If when={(current() || upcoming()) && entry().line.translation ? entry().line.translation : null}>
                    {(translation) => (
                      <Text class="text-center text-[16px] leading-6 text-scrim-foreground/65">{translation()}</Text>
                    )}
                  </If>
                </View>
              );
            }}
          </Each>
        </View>
      </If>
    </View>
  );
}
