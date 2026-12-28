// One imported TVBox config as its own topic page: left/top channels for live entries (when the
// config declares lives) and playback sites. Nothing here is merged into global live sources;
// live playlists are loaded only after opening a live entry.
import { computed, signal, Scroll, Text, View } from "nsh";
import {
  Card,
  Empty,
  formFactor,
  GAP,
  gutterX,
  Icon,
  IconButton,
  Pressable,
} from "../../components/ui";
import { t } from "../../core/i18n";
import { chooseHomeCatalog } from "../../core/plugins";
import { selectChannel, selectRootTab } from "../../core/prefs";
import { findTvBoxTopic, playbackSources } from "../../core/sources";
import { nav, type TvBoxTopicRoute } from "../../router";

type TopicChannel = "live" | "sites";

interface TopicChannelItem {
  id: TopicChannel;
  label: string;
  count: number;
}

export function TvBoxTopicPage(props: { route: TvBoxTopicRoute }) {
  const topic = computed(() => findTvBoxTopic(props.route.topicId));
  const initial = findTvBoxTopic(props.route.topicId);
  const channel = signal<TopicChannel>(initial?.hasLive ? "live" : "sites");
  const sites = computed(() => {
    const current = topic();
    if (!current) return [];
    const ids = new Set(current.sourceIds);
    return playbackSources().filter((source) => ids.has(source.id));
  });
  const channels = computed<TopicChannelItem[]>(() => {
    const current = topic();
    if (!current) return [];
    const list: TopicChannelItem[] = [];
    if (current.hasLive) list.push({ id: "live", label: t("live.title"), count: current.lives.length });
    list.push({ id: "sites", label: t("sources.tvbox_topic_sites"), count: sites().length });
    return list;
  });
  const activeChannel = () => {
    const current = channel();
    return channels().some((item) => item.id === current) ? current : channels()[0]?.id ?? "sites";
  };

  const openSite = (sourceId: string) => {
    chooseHomeCatalog(`tvbox:${sourceId}`);
    nav.pop();
    selectChannel("home");
    selectRootTab("home");
  };

  return (
    <Scroll class="flex-1">
      <View class={`flex-1 flex-col ${GAP.section} ${gutterX()} py-4`}>
        <View class="flex-row items-center gap-2">
          <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => nav.pop()} />
          <View class="min-w-0 flex-1 flex-col">
            <Text class="text-[27px] font-bold text-foreground line-clamp-1">
              {topic()?.name ?? t("sources.tvbox_topics")}
            </Text>
            <If when={topic()?.configUrl ?? null}>
              {(url) => <Text class="text-[12px] text-muted-foreground line-clamp-1">{url()}</Text>}
            </If>
          </View>
        </View>

        <If
          when={topic()}
          else={
            <Empty icon="film" title={t("sources.tvbox_topic_missing")}>
              <Text class="text-[13px] text-muted-foreground">{t("common.back")}</Text>
            </Empty>
          }
        >
          <View class={`flex-1 ${formFactor() !== "phone" ? "flex-row gap-5" : "flex-col gap-4"}`}>
            <Card padded class={formFactor() !== "phone" ? "w-[200px] shrink-0 self-start" : "w-full"}>
              <View class={formFactor() !== "phone" ? "flex-col gap-1" : "flex-row flex-wrap gap-2"}>
                <Each of={channels()} key={(item) => item.id}>
                  {(item) => (
                    <Pressable
                      onPress={() => channel.set(item().id)}
                      accessibilityLabel={item().label}
                      class={`flex-row items-center justify-between gap-3 rounded-xl px-3 py-2 ${
                        activeChannel() === item().id ? "bg-primary/15" : ""
                      }`}
                    >
                      <Text
                        class={`text-[15px] ${
                          activeChannel() === item().id ? "font-bold text-foreground" : "font-medium text-muted-foreground"
                        }`}
                      >
                        {item().label}
                      </Text>
                      <Text class="text-[12px] text-muted-foreground">{item().count}</Text>
                    </Pressable>
                  )}
                </Each>
              </View>
            </Card>

            <View class="min-w-0 flex-1 flex-col gap-3">
              <If
                when={activeChannel() === "live"}
                else={
                  <View class="flex-col gap-2">
                    <Text class="text-[13px] text-muted-foreground">{t("sources.tvbox_topic_sites_hint")}</Text>
                    <If
                      when={sites().length > 0}
                      else={<Empty icon="film" title={t("sources.tvbox_topic_no_sites")} />}
                    >
                      <Each of={sites()} key={(source) => source.id}>
                        {(source) => (
                          <Card padded>
                            <View class="flex-row items-center gap-3">
                              <View class="min-w-0 flex-1 flex-col gap-0.5">
                                <Text class="text-[15px] font-semibold text-foreground line-clamp-1">{source().name}</Text>
                                <Text class="text-[12px] text-muted-foreground line-clamp-1">
                                  {source().config.api ?? ""}
                                </Text>
                              </View>
                              <Pressable
                                onPress={() => openSite(source().id)}
                                accessibilityLabel={t("sources.tvbox_topic_site_open")}
                                class="rounded-xl bg-secondary px-3 py-2"
                              >
                                <Text class="text-[13px] font-semibold text-foreground">
                                  {t("sources.tvbox_topic_site_open")}
                                </Text>
                              </Pressable>
                            </View>
                          </Card>
                        )}
                      </Each>
                    </If>
                  </View>
                }
              >
                <View class="flex-col gap-2">
                  <Text class="text-[13px] text-muted-foreground">{t("sources.tvbox_topic_live_hint")}</Text>
                  <If
                    when={(topic()?.lives.length ?? 0) > 0}
                    else={<Empty icon="tv" title={t("live.topic_empty")} />}
                  >
                    <Each of={topic()?.lives ?? []} key={(live) => live.id}>
                      {(live) => (
                        <Pressable
                          onPress={() => nav.openTvBoxLive(props.route.topicId, live().id)}
                          accessibilityLabel={live().name}
                          class="rounded-(--radius)"
                        >
                          <Card padded>
                            <View class="flex-row items-center gap-3">
                              <View class="min-w-0 flex-1 flex-col gap-0.5">
                                <Text class="text-[15px] font-semibold text-foreground line-clamp-1">{live().name}</Text>
                                <Text class="text-[12px] text-muted-foreground line-clamp-1">{live().url}</Text>
                              </View>
                              <Icon name="forward" size="sm" tone="muted" />
                            </View>
                          </Card>
                        </Pressable>
                      )}
                    </Each>
                  </If>
                </View>
              </If>
            </View>
          </View>
        </If>
      </View>
    </Scroll>
  );
}
