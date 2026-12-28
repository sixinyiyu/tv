// Renders a declarative `CatalogPage` returned by `Catalog.page()`:
// - template "topic"/"channel": header (+ backdrop) + chips/sorts + SectionBlocks
// - template "campaign": banner + countdown + benefits + actions + sections + rules text
import { computed, effect, openUrl, resource, Scroll, signal, Text, View } from "nsh";
import { AppImage } from "../../components/AppImage";
import type { CatalogPage, LiveChannel, Media } from "ntv-native";
import { SectionBlock } from "../../components/SectionBlock";
import {
  Badge,
  Button,
  Card,
  Centered,
  Empty,
  formFactor,
  GAP,
  gutterX,
  Icon,
  ICON_NAMES,
  type IconName,
  IconButton,
  Spinner,
} from "../../components/ui";
import { t } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import { loadCatalogPage, type PluginInfo } from "../../core/plugins";
import { playLiveChannel, playMediaDirect } from "../../core/playback/direct";
import { nav } from "../../router";

export interface CatalogPageViewProps {
  plugin: PluginInfo;
  pageId: string;
  title?: string;
  onBack?: () => void;
}

const iconName = (name?: string | null): IconName | null =>
  name && (ICON_NAMES as string[]).includes(name) ? (name as IconName) : null;

function headerHeight(): number {
  switch (formFactor()) {
    case "tv":
      return 280;
    case "desktop":
      return 220;
    case "tablet":
      return 210;
    default:
      return 160;
  }
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return days > 0 ? `${days} 天 ${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function CatalogPageView(props: CatalogPageViewProps) {
  const chip = signal("");
  const sort = signal("");
  const now = signal(Date.now());

  const source = computed(() => ({
    plugin: props.plugin,
    pageId: props.pageId,
    options: { chip: chip(), sort: sort() },
  }));

  const page = resource(source, async (input, info) => {
    const options: Record<string, string> = {};
    if (input.options.chip) options.chip = input.options.chip;
    if (input.options.sort) options.sort = input.options.sort;
    return loadCatalogPage(input.plugin, input.pageId, options, info.signal);
  });

  effect(() => {
    if (page()?.template !== "campaign" || !page()?.countdownEnd) return;
    const timer = setInterval(() => now.set(Date.now()), 1000);
    return () => clearInterval(timer);
  });

  const current = (): CatalogPage => page()!;

  const openList = (listId: string, title: string) => nav.openCatalogList(props.plugin.id, listId, title);
  const openMedia = (media: Media) => nav.openDetail(props.plugin.id, media.id, media.title);
  const playMedia = (media: Media) => {
    if (!playMediaDirect(props.plugin.id, media)) openMedia(media);
  };
  const playLive = (channel: LiveChannel) => {
    playLiveChannel(props.plugin.id, channel);
  };
  const openPage = (pageId: string, title: string) => nav.openCatalogPage(props.plugin.id, pageId, title);

  const activeChip = () => chip() || current().chips.find((item) => item.default)?.id || current().chips[0]?.id || "";
  const activeSort = () => sort() || current().sorts.find((item) => item.default)?.id || current().sorts[0]?.id || "";

  const runAction = (action: { url?: string | null; page?: string | null; label: string }) => {
    if (action.url) {
      void openUrl(action.url).catch(() => undefined);
    } else if (action.page) {
      openPage(action.page, action.label);
    }
  };

  return (
    <Scroll class="flex-1">
      <View class={`flex-1 flex-col ${GAP.section} py-4`}>
        <If when={props.onBack}>
          {(onBack) => (
            <View class={`flex-row items-center gap-2 ${gutterX()}`}>
              <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => onBack()()} />
              <Text class="text-[27px] font-bold text-foreground">{props.title ?? ""}</Text>
            </View>
          )}
        </If>

        <If when={page.loading() && !page()}>
          <Centered>
            <View class="items-center gap-3">
              <Spinner size="md" tone="muted" />
              <Text class="text-[15px] text-muted-foreground">{t("common.loading")}</Text>
            </View>
          </Centered>
        </If>

        <If when={page.error() !== undefined && !page()}>
          <Empty icon="alert" title={t("common.load_failed")} description={errorMessage(page.error())}>
            <Button label={t("common.retry")} variant="secondary" onPress={() => page.refetch()} />
          </Empty>
        </If>

        <If when={!page.loading() && page.error() === undefined && !page()}>
          <Empty icon="film" title={t("common.none")} />
        </If>

        <If when={page() !== null && page() !== undefined}>
          {() => (
            <>
              {/* header / backdrop */}
              <View class={gutterX()}>
                <If
                  when={current().backdrop ?? null}
                  else={
                    <Card padded>
                      <View class={`flex-col ${GAP.compact}`}>
                        <If when={current().subtitle ?? null}>{(sub) => <Text class="text-[14px] font-semibold text-primary">{sub()}</Text>}</If>
                        <Text class="text-[32px] font-bold text-foreground">{current().title}</Text>
                        <If when={current().description ?? null}>{(desc) => <Text class="text-[14px] text-muted-foreground">{desc()}</Text>}</If>
                      </View>
                    </Card>
                  }
                >
                  {(src) => (
                    <View class="relative w-full overflow-hidden rounded-(--radius) bg-secondary" style={{ height: headerHeight() }}>
                      <AppImage src={src()} style={{ objectFit: "cover" }} class="absolute inset-0 w-full h-full" accessibilityLabel={current().title} />
                      <View
                        class="absolute inset-0"
                        style={{ backgroundImage: "linear-gradient(90deg, rgba(5,8,11,0.94) 0%, rgba(5,8,11,0.62) 45%, rgba(5,8,11,0.25) 100%), linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)" }}
                      />
                      <View class="absolute inset-y-0 left-0 flex-col justify-center gap-2 px-8" style={{ maxWidth: "72%" }}>
                        <If when={current().subtitle ?? null}>{(sub) => <Text class="text-[14px] font-semibold text-primary">{sub()}</Text>}</If>
                        <Text class="text-[36px] font-bold text-foreground line-clamp-1">{current().title}</Text>
                        <If when={current().description ?? null}>{(desc) => <Text class="text-[14px] text-muted-foreground line-clamp-2">{desc()}</Text>}</If>
                      </View>
                    </View>
                  )}
                </If>
              </View>

              {/* chips + sorts */}
              <If when={current().chips.length > 0 || current().sorts.length > 0}>
                <View class={`flex-row flex-wrap items-center gap-2 ${gutterX()}`}>
                  <Each of={current().chips} key={(item) => item.id}>
                    {(item) => (
                      <Button
                        label={item().title}
                        size="sm"
                        variant={activeChip() === item().id ? "primary" : "secondary"}
                        onPress={() => chip.set(item().id)}
                      />
                    )}
                  </Each>
                  <If when={current().sorts.length > 0}>
                    <View class="w-4" />
                  </If>
                  <Each of={current().sorts} key={(item) => item.id}>
                    {(item) => (
                      <Button
                        label={item().title}
                        size="sm"
                        variant={activeSort() === item().id ? "primary" : "ghost"}
                        onPress={() => sort.set(item().id)}
                      />
                    )}
                  </Each>
                </View>
              </If>

              {/* campaign: countdown + benefits + actions */}
              <If when={current().template === "campaign"}>
                <View class={`flex-col ${GAP.section} ${gutterX()}`}>
                  <If when={current().countdownEnd ?? null}>
                    {(end) => (
                      <View class="flex-row items-center gap-3">
                        <Badge label={t("channels.countdown", { time: formatCountdown(end() - now()) })} variant="warning" />
                      </View>
                    )}
                  </If>
                  <If when={current().actions.length > 0}>
                    <View class="flex-row flex-wrap items-center gap-3">
                      <Each of={current().actions} key={(action) => action.id}>
                        {(action) => (
                          <Button
                            label={action().label}
                            size="lg"
                            variant={action().primary ? "primary" : "secondary"}
                            onPress={() => runAction(action())}
                          />
                        )}
                      </Each>
                    </View>
                  </If>
                  <If when={current().benefits.length > 0}>
                    <View class="flex-row flex-wrap items-stretch gap-3">
                      <Each of={current().benefits} key="index">
                        {(benefit) => (
                          <Card padded class="flex-1 min-w-[200px]">
                            <View class="flex-row items-center gap-3">
                              <View class="size-10 items-center justify-center rounded-xl bg-primary/15">
                                <Icon name={iconName(benefit().icon) ?? "sparkles"} tone="highlight" />
                              </View>
                              <View class="min-w-0 flex-1 flex-col">
                                <Text class="text-[16px] font-bold text-foreground">{benefit().title}</Text>
                                <If when={benefit().description ?? null}>
                                  {(description) => <Text class="text-[12px] text-muted-foreground line-clamp-1">{description()}</Text>}
                                </If>
                              </View>
                            </View>
                          </Card>
                        )}
                      </Each>
                    </View>
                  </If>
                </View>
              </If>

              {/* sections */}
              <If when={current().sections.length > 0}>
                <Each of={current().sections} key={(section) => `${section.layout}:${section.id}`}>
                  {(section) => (
                    <SectionBlock
                      section={section()}
                      plugin={props.plugin}
                      onOpenList={openList}
                      onOpenMedia={openMedia}
                      onPlayMedia={playMedia}
                      onPlayLive={playLive}
                      onOpenPage={openPage}
                    />
                  )}
                </Each>
              </If>

              {/* rules / text */}
              <If when={current().text ?? null}>
                {(text) => (
                  <View class={gutterX()}>
                    <Card padded>
                      <Text class="text-[14px] text-muted-foreground">{text()}</Text>
                    </Card>
                  </View>
                )}
              </If>
            </>
          )}
        </If>
      </View>
    </Scroll>
  );
}
