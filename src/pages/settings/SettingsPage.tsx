// Settings: two-column on TV / tablet / desktop (categories + content) and a grouped list on phone.
// 通用: TV mode + language; 首页与频道: ChannelsPage; 插件管理: plugins tab; 关于: app version.
import { appInfo, effect, type JSX, Scroll, signal, type Signal, Text, untracked, View } from "nsh";
import { t, uiLanguage } from "../../core/i18n";
import { homeCatalog, listPlugins } from "../../core/plugins";
import {
  languagePref,
  selectRootTab,
  setLanguagePref,
  setTvModePref,
  settingsSection,
  tvModePref,
  type LanguagePref,
  type SettingsSection,
  type TvModePref,
} from "../../core/prefs";
import {
  Button,
  Card,
  formFactor,
  GAP,
  gutterX,
  Icon,
  Pressable,
  TabBarSpacer,
} from "../../components/ui";
import { ChannelsPage } from "./ChannelsPage";
import { SourcesPage } from "../sources/SourcesPage";
import { LiveSourcesPage } from "../live/LiveSourcesPage";
import { MusicSourcesPage } from "../music/MusicSourcesPage";
import { playbackSources } from "../../core/sources";
import { liveSources } from "../../core/live";
import { musicSources } from "../../core/music";
import { favoriteItems } from "../../core/library/favorites";

const tvModes = (): readonly { id: TvModePref; label: string }[] => [
  { id: "auto", label: t("tv.mode_auto") },
  { id: "on", label: t("tv.mode_on") },
  { id: "off", label: t("tv.mode_off") },
];

const languages = (): readonly { id: LanguagePref; label: string }[] => [
  { id: "", label: t("language.system") },
  { id: "zh", label: t("language.name.zh") },
  { id: "en", label: t("language.name.en") },
];

function ChoiceButtons<T extends string>(props: {
  value: T;
  choices: readonly { id: T; label: string }[];
  onChoose: (id: T) => void;
}) {
  return (
    <View class="flex-row flex-wrap items-center gap-2">
      <Each of={props.choices} key={(choice) => choice.id}>
        {(choice) => (
          <Button
            label={choice().label}
            size="sm"
            variant={props.value === choice().id ? "primary" : "secondary"}
            onPress={() => props.onChoose(choice().id)}
          />
        )}
      </Each>
    </View>
  );
}

function SettingRow(props: { title: string; hint?: string; children: JSX.Element }) {
  return (
    <View class="flex-row items-center justify-between gap-4 py-3">
      <View class="min-w-0 flex-1 flex-col gap-0.5">
        <Text class="text-[15px] font-semibold text-foreground">{props.title}</Text>
        <If when={props.hint}>{(hint) => <Text class="text-[12px] text-muted-foreground">{hint()}</Text>}</If>
      </View>
      {props.children}
    </View>
  );
}

function EntryRow(props: { title: string; hint: string; onPress: () => void }) {
  return (
    <Pressable onPress={props.onPress} accessibilityLabel={props.title} class="rounded-xl">
      <View class="flex-row items-center gap-3 py-3">
        <View class="min-w-0 flex-1 flex-col gap-0.5">
          <Text class="text-[15px] font-semibold text-foreground">{props.title}</Text>
          <Text class="text-[12px] text-muted-foreground line-clamp-1">{props.hint}</Text>
        </View>
        <Icon name="forward" size="sm" tone="muted" />
      </View>
    </Pressable>
  );
}

function CategoryButton(props: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityLabel={props.label}
      class={`rounded-xl px-4 py-3 ${props.active ? "bg-primary/15" : ""}`}
    >
      <Text class={`text-[16px] ${props.active ? "font-bold text-foreground" : "font-medium text-muted-foreground"}`}>
        {props.label}
      </Text>
    </Pressable>
  );
}

function PhoneSettings(props: {
  version: string;
  homeName: string;
  pluginCount: number;
  sourceCount: number;
  liveSourceCount: number;
  musicSourceCount: number;
  favoriteCount: number;
  onChannels: () => void;
  onSources: () => void;
  onLive: () => void;
  onMusic: () => void;
}) {
  return (
    <View class={`flex-col ${GAP.section} ${gutterX()}`}>
      <Card padded>
        <View class={`flex-col ${GAP.compact}`}>
          <Text class="text-[15px] font-semibold text-muted-foreground">{t("settings.general")}</Text>
          <View class="flex-col gap-1">
            <Text class="text-[14px] font-semibold text-foreground">{t("tv.mode")}</Text>
            <ChoiceButtons value={tvModePref()} choices={tvModes()} onChoose={setTvModePref} />
          </View>
          <View class="flex-col gap-1">
            <Text class="text-[14px] font-semibold text-foreground">{t("language.title")}</Text>
            <ChoiceButtons value={languagePref()} choices={languages()} onChoose={setLanguagePref} />
          </View>
        </View>
      </Card>

      <Card padded>
        <View class={`flex-col ${GAP.compact}`}>
          <EntryRow
            title={t("settings.home_channels")}
            hint={t("settings.home_source_line", { name: props.homeName })}
            onPress={props.onChannels}
          />
          <EntryRow
            title={t("settings.sources")}
            hint={t("settings.sources_line", { count: props.sourceCount })}
            onPress={props.onSources}
          />
          <EntryRow
            title={t("settings.live_sources")}
            hint={t("settings.live_sources_line", { count: props.liveSourceCount })}
            onPress={props.onLive}
          />
          <EntryRow
            title={t("settings.music_sources")}
            hint={t("settings.music_sources_line", { count: props.musicSourceCount })}
            onPress={props.onMusic}
          />
          <EntryRow
            title={t("favorites.title")}
            hint={props.favoriteCount > 0 ? t("favorites.count", { count: props.favoriteCount }) : t("favorites.empty")}
            onPress={() => selectRootTab("favorites")}
          />
          <EntryRow
            title={t("settings.plugins")}
            hint={t("settings.plugins_line", { count: props.pluginCount })}
            onPress={() => selectRootTab("plugins")}
          />
          <View class="pt-1">
            <Text class="text-[14px] font-semibold text-foreground">LeTV</Text>
            {props.version ? (
              <Text class="text-[12px] text-muted-foreground">{t("about.version", { version: props.version })}</Text>
            ) : null}
          </View>
        </View>
      </Card>
    </View>
  );
}

function SettingsRoot(props: {
  section: Signal<SettingsSection>;
  onChannels: () => void;
  onSources: () => void;
  onLive: () => void;
  onMusic: () => void;
}) {
  const phone = () => formFactor() === "phone";
  const section = () => props.section();
  const version = appInfo().version ?? "";
  const homeName = () => homeCatalog(uiLanguage())?.name ?? t("channels.no_source");
  const pluginCount = () => listPlugins(uiLanguage()).length;
  const sourceCount = () => playbackSources().length;
  const liveSourceCount = () => liveSources().length;
  const musicSourceCount = () => musicSources().length;
  const favoriteCount = () => favoriteItems().length;

  return (
    <Scroll class="flex-1">
      <View class={`flex-1 ${GAP.section} py-4`}>
        <View class={`flex-row items-center justify-between ${gutterX()}`}>
          <View class="min-w-0 flex-1 flex-row items-center gap-2">
            <Text class="text-[27px] font-bold text-foreground">{t("settings.title")}</Text>
            <Text class="text-[13px] text-muted-foreground">LeTV</Text>
          </View>
        </View>

        <If
          when={!phone()}
          else={
            <PhoneSettings
              version={version}
              homeName={homeName()}
              pluginCount={pluginCount()}
              sourceCount={sourceCount()}
              liveSourceCount={liveSourceCount()}
              musicSourceCount={musicSourceCount()}
              favoriteCount={favoriteCount()}
              onChannels={props.onChannels}
              onSources={props.onSources}
              onLive={props.onLive}
              onMusic={props.onMusic}
            />
          }
        >
          <View class={`flex-row items-start ${GAP.section} ${gutterX()}`}>
            <View class="w-[230px] shrink-0 flex-col gap-1">
              <CategoryButton
                label={t("settings.general")}
                active={section() === "general"}
                onPress={() => props.section.set("general")}
              />
              <CategoryButton label={t("settings.home_channels")} active={false} onPress={props.onChannels} />
              <CategoryButton label={t("settings.sources")} active={false} onPress={props.onSources} />
              <CategoryButton label={t("settings.live_sources")} active={false} onPress={props.onLive} />
              <CategoryButton label={t("settings.music_sources")} active={false} onPress={props.onMusic} />
              <CategoryButton label={t("settings.plugins")} active={false} onPress={() => selectRootTab("plugins")} />
              <CategoryButton
                label={t("settings.about")}
                active={section() === "about"}
                onPress={() => props.section.set("about")}
              />
            </View>

            <View class="min-w-0 flex-1">
              <Card padded>
                <If
                  when={section() === "general"}
                  else={
                    <View class={`flex-col ${GAP.compact}`}>
                      <Text class="text-[15px] font-semibold text-muted-foreground">{t("settings.about")}</Text>
                      <Text class="text-[22px] font-bold text-foreground">LeTV</Text>
                      <If when={!!version}>
                        {(v) => (
                          <Text class="text-[13px] text-muted-foreground">
                            {t("about.version", {
                              version: `${v()}${appInfo().build ? ` (build ${appInfo().build})` : ""}`,
                            })}
                          </Text>
                        )}
                      </If>
                    </View>
                  }
                >
                  <View class={`flex-col ${GAP.compact}`}>
                    <Text class="text-[15px] font-semibold text-muted-foreground">{t("settings.general")}</Text>
                    <SettingRow title={t("tv.mode")} hint={t("settings.tv_mode_hint")}>
                      <ChoiceButtons value={tvModePref()} choices={tvModes()} onChoose={setTvModePref} />
                    </SettingRow>
                    <SettingRow title={t("language.title")} hint={t("settings.language_hint")}>
                      <ChoiceButtons value={languagePref()} choices={languages()} onChoose={setLanguagePref} />
                    </SettingRow>
                    <EntryRow
                      title={t("settings.home_channels")}
                      hint={t("settings.home_source_line", { name: homeName() })}
                      onPress={props.onChannels}
                    />
                    <EntryRow
                      title={t("settings.sources")}
                      hint={t("settings.sources_line", { count: sourceCount() })}
                      onPress={props.onSources}
                    />
                    <EntryRow
                      title={t("settings.live_sources")}
                      hint={t("settings.live_sources_line", { count: liveSourceCount() })}
                      onPress={props.onLive}
                    />
                    <EntryRow
                      title={t("settings.music_sources")}
                      hint={t("settings.music_sources_line", { count: musicSourceCount() })}
                      onPress={props.onMusic}
                    />
                    <EntryRow
                      title={t("favorites.title")}
                      hint={favoriteCount() > 0 ? t("favorites.count", { count: favoriteCount() }) : t("favorites.empty")}
                      onPress={() => selectRootTab("favorites")}
                    />
                    <EntryRow
                      title={t("settings.plugins")}
                      hint={t("settings.plugins_line", { count: pluginCount() })}
                      onPress={() => selectRootTab("plugins")}
                    />
                  </View>
                </If>
              </Card>
            </View>
          </View>
        </If>
      </View>
      <If when={phone()}>
        <TabBarSpacer />
      </If>
    </Scroll>
  );
}

export function SettingsPage() {
  const section = signal<SettingsSection>(settingsSection());
  effect(() => {
    const target = settingsSection();
    untracked(() => section.set(target));
  });
  return (
    <If
      when={section() === "channels"}
      else={
        <If
          when={section() === "sources"}
          else={
            <If
              when={section() === "live"}
              else={
                <If
                  when={section() === "music"}
                  else={
                    <SettingsRoot
                      section={section}
                      onChannels={() => section.set("channels")}
                      onSources={() => section.set("sources")}
                      onLive={() => section.set("live")}
                      onMusic={() => section.set("music")}
                    />
                  }
                >
                  <MusicSourcesPage onBack={() => section.set("general")} />
                </If>
              }
            >
              <LiveSourcesPage onBack={() => section.set("general")} />
            </If>
          }
        >
          <SourcesPage onBack={() => section.set("general")} />
        </If>
      }
    >
      <ChannelsPage onBack={() => section.set("general")} />
    </If>
  );
}
