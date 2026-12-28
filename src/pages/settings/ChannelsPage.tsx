// Settings → 首页与频道: choose the home catalog plugin, toggle which content channels appear in the top
// navigation, and preview how the current plugin's `Catalog.home()` sections will render (plus fallback notes).
import { cleanup, computed, resource, Scroll, Text, View } from "nsh";
import {
  Badge,
  Button,
  Card,
  Empty,
  formFactor,
  GAP,
  gutterX,
  IconButton,
  Pressable,
  Spinner,
  TabBarSpacer,
} from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import {
  cachedHomeSections,
  cancelHomePrefetch,
  catalogPlugins,
  chooseHomeCatalog,
  homeCacheKey,
  homeCatalog,
  loadHomeCatalogSections,
  missingSettings,
  pluginConfigOf,
  scheduleHomePrefetch,
} from "../../core/plugins";
import { allChannels, isChannelDisabled, probeCatalogPref, setChannelDisabled, setProbeCatalogPref } from "../../core/prefs";

export function ChannelsPage(props: { onBack?: () => void }) {
  const plugins = computed(() => catalogPlugins(uiLanguage()));
  const active = computed(() => homeCatalog(uiLanguage()));
  const wide = () => formFactor() !== "phone";

  const source = computed(() => {
    const plugin = active();
    if (!plugin || missingSettings(plugin).length > 0) return null;
    return { plugin, config: JSON.stringify(plugin.config ?? pluginConfigOf(plugin.id)) };
  });

  const preview = resource(source, async (input, info) => {
    if (!input) return null;
    try {
      return await loadHomeCatalogSections(input.plugin, info.signal);
    } catch {
      return null;
    }
  });

  const previewSections = () => {
    const live = preview();
    if (Array.isArray(live)) return live;
    const plugin = active();
    return plugin ? cachedHomeSections(homeCacheKey(plugin)) ?? [] : [];
  };

  cleanup(() => cancelHomePrefetch());

  return (
    <Scroll class="flex-1">
      <View class={`flex-1 flex-col ${GAP.section} py-4`}>
        <View class={`flex-row items-center gap-2 ${gutterX()}`}>
          <If when={props.onBack}>
            {(onBack) => <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => onBack()()} />}
          </If>
          <View class="min-w-0 flex-1 flex-col">
            <Text class="text-[27px] font-bold text-foreground">{t("channels.title")}</Text>
            <Text class="text-[13px] text-muted-foreground">{t("channels.home_source_hint")}</Text>
          </View>
        </View>

        <View class={`${gutterX()} ${wide() ? "flex-row items-start" : "flex-col"} ${GAP.section}`}>
          <View class={`${wide() ? "flex-1 min-w-0" : "w-full"} flex-col ${GAP.section}`}>
            {/* Home source */}
            <View class={`flex-col ${GAP.compact}`}>
              <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("channels.home_source")}</Text>
              <Card padded>
                <View class={`flex-col ${GAP.compact}`}>
                  <If
                    when={plugins().length > 0}
                    else={<Empty icon="film" title={t("plugins.home.none")} />}
                  >
                    <Each of={plugins()} key={(plugin) => plugin.id}>
                      {(plugin) => (
                        <Pressable
                          onPress={() => chooseHomeCatalog(plugin().id)}
                          onFocus={() => {
                            if (formFactor() === "tv") scheduleHomePrefetch(plugin());
                          }}
                          onBlur={() => {
                            if (formFactor() === "tv") cancelHomePrefetch();
                          }}
                          accessibilityLabel={plugin().name}
                          class={`rounded-xl px-2 py-2 ${active()?.id === plugin().id ? "bg-primary/10" : ""}`}
                        >
                          <View class="flex-row items-center gap-3">
                            <View
                              class="size-4 items-center justify-center rounded-full border-2"
                              classList={{
                                "border-primary": active()?.id === plugin().id,
                                "border-muted-foreground": active()?.id !== plugin().id,
                              }}
                            >
                              <If when={active()?.id === plugin().id}>
                                <View class="size-2 rounded-full bg-primary" />
                              </If>
                            </View>
                            <View class="min-w-0 flex-1 flex-col">
                              <View class="flex-row items-center gap-2">
                                <Text class="text-[15px] font-semibold text-foreground line-clamp-1">{plugin().name}</Text>
                                <If when={missingSettings(plugin()).length > 0}>
                                  <Badge label={t("plugins.needs_setup")} variant="warning" />
                                </If>
                              </View>
                              <If when={plugin().description}>
                                {(desc) => <Text class="text-[12px] text-muted-foreground line-clamp-1">{desc()}</Text>}
                              </If>
                            </View>
                          </View>
                        </Pressable>
                      )}
                    </Each>
                  </If>
                </View>
              </Card>
            </View>

            {/* TVBox empty-channel probing */}
            <View class={`flex-col ${GAP.compact}`}>
              <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("channels.probe")}</Text>
              <Card padded>
                <View class="flex-row items-center gap-3">
                  <View class="min-w-0 flex-1 flex-col gap-0.5">
                    <Text class="text-[15px] font-semibold text-foreground">{t("channels.probe_title")}</Text>
                    <Text class="text-[12px] text-muted-foreground">{t("channels.probe_hint")}</Text>
                  </View>
                  <Button
                    label={probeCatalogPref() ? t("plugins.enabled") : t("plugins.disabled")}
                    size="sm"
                    variant={probeCatalogPref() ? "primary" : "secondary"}
                    onPress={() => setProbeCatalogPref(!probeCatalogPref())}
                  />
                </View>
              </Card>
            </View>

            {/* Channel management */}
            <View class={`flex-col ${GAP.compact}`}>
              <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("channels.manage")}</Text>
              <Text class="px-1 text-[12px] text-muted-foreground">{t("channels.manage_hint")}</Text>
              <Card padded>
                <If
                  when={allChannels().length > 0}
                  else={<Text class="text-[13px] text-muted-foreground">{t("channels.no_channels")}</Text>}
                >
                  <View class={`flex-col ${GAP.compact}`}>
                    <Each of={allChannels()} key={(channel) => channel.id}>
                      {(channel) => {
                        const enabled = () => !isChannelDisabled(channel().id);
                        return (
                          <View class="flex-row items-center gap-3 py-1">
                            <Text class="flex-1 text-[15px] font-medium text-foreground">{channel().title}</Text>
                            <Button
                              label={enabled() ? t("plugins.enabled") : t("plugins.disabled")}
                              size="sm"
                              variant={enabled() ? "primary" : "secondary"}
                              onPress={() => setChannelDisabled(channel().id, enabled())}
                            />
                          </View>
                        );
                      }}
                    </Each>
                  </View>
                </If>
              </Card>
            </View>
          </View>

          {/* Layout preview */}
          <View class={`${wide() ? "flex-1 min-w-0" : "w-full"} flex-col ${GAP.compact}`}>
            <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("channels.preview")}</Text>
            <Text class="px-1 text-[12px] text-muted-foreground">{t("channels.preview_hint")}</Text>
            <Card padded>
              <View class={`flex-col ${GAP.compact}`}>
                <View class="flex-row items-center justify-between gap-2">
                  <Text class="text-[15px] font-semibold text-foreground">
                    {active()?.name ?? t("channels.no_source")}
                  </Text>
                  <Text class="text-[12px] text-muted-foreground">
                    {t("channels.sections_count", { count: previewSections().length })}
                  </Text>
                </View>

                <If when={!active()}>
                  <Empty icon="film" title={t("channels.no_source")} />
                </If>

                <If when={!!active() && missingSettings(active()!).length > 0}>
                  <Text class="text-[13px] text-muted-foreground">{t("plugins.needs_setup")}</Text>
                </If>

                <If when={preview.loading() && previewSections().length === 0}>
                  <View class="flex-row items-center gap-2">
                    <Spinner size="sm" tone="muted" />
                    <Text class="text-[13px] text-muted-foreground">{t("common.loading")}</Text>
                  </View>
                </If>

                <If when={preview.error() !== undefined && previewSections().length === 0}>
                  <Text class="text-[13px] text-destructive">{errorMessage(preview.error())}</Text>
                </If>

                <If when={previewSections().length === 0 && !preview.loading()}>
                  <Text class="text-[13px] text-muted-foreground">{t("channels.preview_empty")}</Text>
                </If>

                <Each of={previewSections()} key={(section) => section.id}>
                  {(section) => (
                    <View class="flex-row items-center gap-2 rounded-xl bg-secondary px-3 py-2">
                      <Text class="min-w-0 flex-1 text-[14px] font-medium text-foreground line-clamp-1">
                        {section().title}
                      </Text>
                      <Text class="text-[12px] text-muted-foreground">{section().layout}</Text>
                    </View>
                  )}
                </Each>
              </View>
            </Card>

            <Card padded>
              <View class={`flex-col ${GAP.compact}`}>
                <Text class="text-[14px] font-semibold text-warning">{t("channels.fallback_title")}</Text>
                <Text class="text-[13px] text-muted-foreground">{t("channels.fallback")}</Text>
              </View>
            </Card>
          </View>
        </View>
      </View>
      <If when={formFactor() === "phone"}>
        <TabBarSpacer />
      </If>
    </Scroll>
  );
}
