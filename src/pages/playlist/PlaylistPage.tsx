// 播放列表页: the active playback queue beside the current episode, with a preview card and the
// "接下来播放" list; selecting an item switches the queue index and returns to the player.
import { Scroll, Text, View } from "nsh";
import { AppImage } from "../../components/AppImage";
import {
  Card,
  Empty,
  formFactor,
  GAP,
  gutterX,
  Page,
  Pressable,
} from "../../components/ui";
import { t } from "../../core/i18n";
import { watchHistory } from "../../core/playback/history";
import { playbackSession, selectPlaybackIndex } from "../../core/playback/session";
import { nav } from "../../router";

function previewHeight(): number {
  switch (formFactor()) {
    case "tv":
      return 460;
    case "desktop":
      return 380;
    case "tablet":
      return 360;
    default:
      return 200;
  }
}

export function PlaylistPage() {
  const session = () => playbackSession();
  const wide = () => formFactor() !== "phone";

  const choose = (index: number) => {
    selectPlaybackIndex(index);
    nav.pop();
  };

  return (
    <Page title={t("playback.list_title")} onBack={() => nav.pop()} popOnBack>
      <Scroll class="flex-1">
        <View class={`flex-1 ${GAP.section} py-4`}>
          <If
            when={session() !== null && session()!.items.length > 0}
            else={
              <Empty icon="list" title={t("playback.list_empty")} />
            }
          >
            {() => {
              const s = () => session()!;
              const current = () => s().items[s().index] ?? null;
              const entry = () => {
                const cur = s();
                return watchHistory().find((item) => item.key === `${cur.pluginId}:${cur.mediaId}`) ?? null;
              };
              const pct = () => {
                const h = entry();
                return h && h.duration > 0 ? Math.min(100, Math.max(0, (h.progress / h.duration) * 100)) : 0;
              };
              return (
                <View class={`${gutterX()} ${wide() ? "flex-row items-start" : "flex-col"} ${GAP.section}`}>
                  {/* preview */}
                  <View class={`${wide() ? "flex-[1.4] min-w-0" : "w-full"} flex-col ${GAP.compact}`}>
                    <View class="flex-row items-end justify-between">
                      <View class="min-w-0 flex-1 flex-col">
                        <Text class="text-[27px] font-bold text-foreground line-clamp-1">{s().title}</Text>
                        <Text class="text-[13px] text-muted-foreground">
                          {current()?.lineName ?? ""} · {t("playback.list_count", { count: s().items.length })}
                        </Text>
                      </View>
                    </View>
                    <View
                      class="relative w-full overflow-hidden rounded-(--radius) bg-secondary"
                      style={{ height: previewHeight() }}
                    >
                      <If when={s().media.backdrop ?? s().media.poster ?? null}>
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
                        style={{ backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.82) 100%)" }}
                      />
                      <View class="absolute left-6 right-6 bottom-5 flex-col gap-2">
                        <Text class="text-[13px] font-semibold text-primary">{t("playback.now")}</Text>
                        <Text class="text-[26px] font-bold text-foreground line-clamp-2">
                          {current()?.episodeName ?? s().title}
                        </Text>
                        <If when={entry() && entry()!.duration > 0}>
                          <View class="h-1.5 w-full rounded-full bg-foreground/20 overflow-hidden">
                            <View class="h-full rounded-full bg-primary" style={{ width: `${pct()}%` }} />
                          </View>
                        </If>
                      </View>
                    </View>
                  </View>

                  {/* queue */}
                  <View class={`${wide() ? "flex-1 min-w-0" : "w-full"} flex-col ${GAP.compact}`}>
                    <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("playback.list_queue")}</Text>
                    <Card padded={false} class="p-2">
                      <View class={`flex-col ${GAP.tight}`}>
                        <Each of={s().items} key={(item, index) => `${index}:${item.episodeUrl}`}>
                          {(item, index) => (
                            <Pressable
                              onPress={() => choose(index())}
                              accessibilityLabel={item().episodeName}
                              class={`rounded-xl ${index() === s().index ? "bg-primary/10" : ""}`}
                            >
                              <View class="flex-row items-center gap-3 px-3 py-2">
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
                        </Each>
                      </View>
                    </Card>
                  </View>
                </View>
              );
            }}
          </If>
        </View>
      </Scroll>
    </Page>
  );
}
