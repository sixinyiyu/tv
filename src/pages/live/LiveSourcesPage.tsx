// 直播源管理: list configured live sources (M3U/M3U8/IPTV txt), append/test/delete a source through
// the built-in `live_m3u` plugin (or any `live` plugin), preview channels/groups before saving, and
// jump to the live page.
import { computed, Scroll, signal, Text, View } from "nsh";
import { AlertDialog, Input } from "nsh/base";
import type { ConfigField, LivePlaylist } from "ntv-native";
import {
  Button,
  Card,
  Empty,
  formFactor,
  GAP,
  gutterX,
  IconButton,
  Spinner,
  TabBarSpacer,
} from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import {
  addLiveSource,
  fetchLivePlaylist,
  fetchLiveSourcePlaylist,
  hasDuplicateLiveSource,
  livePlugins,
  livePluginOf,
  liveSources,
  removeLiveSource,
  forgetLiveSource,
  setLiveSelection,
  type LiveSourceRecord,
} from "../../core/live";
import type { PluginInfo } from "../../core/plugins";
import { selectRootTab } from "../../core/prefs";

interface SourceStatus {
  ok: boolean;
  channels: number;
  groups: number;
  error?: string;
}

interface LivePreview {
  plugin: PluginInfo;
  config: Record<string, string>;
  name: string;
  playlist: LivePlaylist;
}

function groupCount(playlist: LivePlaylist): number {
  return new Set(playlist.channels.map((channel) => channel.group ?? "")).size;
}

function defaultConfig(plugin: PluginInfo): Record<string, string> {
  const next: Record<string, string> = {};
  for (const field of plugin.manifest.fields ?? []) {
    if (field.kind === "select") next[field.name] = field.options[0]?.value ?? "";
    else if (field.kind === "bool") next[field.name] = "false";
    else next[field.name] = "";
  }
  return next;
}

function configSummary(record: LiveSourceRecord, plugin: PluginInfo | null): string {
  const secretFields = new Set(
    (plugin?.manifest.fields ?? []).filter((field) => field.kind === "secret").map((field) => field.name),
  );
  const first = Object.entries(record.config).find(([, value]) => value.trim().length > 0);
  if (!first) return record.pluginId;
  const [key, value] = first;
  return secretFields.has(key) ? `${key}: ••••••••` : value;
}

function FieldEditor(props: { field: ConfigField; value: string; onChange: (next: string) => void }) {
  return (
    <View class={`flex-col ${GAP.compact}`}>
      <Text class="text-[13px] text-muted-foreground">{props.field.label}</Text>
      <If
        when={props.field.kind === "select"}
        else={
          <If
            when={props.field.kind === "bool"}
            else={
              <Input
                value={props.value}
                placeholder={props.field.label}
                masked={props.field.kind === "secret"}
                onChange={({ value }) => props.onChange(value)}
                class="w-full rounded-(--radius) bg-secondary px-3 py-3 text-[15px] text-foreground"
              />
            }
          >
            <Button
              label={props.value === "true" ? t("plugins.enabled") : t("plugins.disabled")}
              size="sm"
              variant={props.value === "true" ? "primary" : "secondary"}
              onPress={() => props.onChange(props.value === "true" ? "false" : "true")}
            />
          </If>
        }
      >
        <View class="flex-row flex-wrap items-center gap-2">
          <Each of={props.field.options} key={(option) => option.value}>
            {(option) => (
              <Button
                label={option().label}
                size="sm"
                variant={props.value === option().value ? "primary" : "secondary"}
                onPress={() => props.onChange(option().value)}
              />
            )}
          </Each>
        </View>
      </If>
    </View>
  );
}

export function LiveSourcesPage(props: { onBack?: () => void }) {
  const plugins = computed(() => livePlugins(uiLanguage()));
  const chosenId = signal<string | null>(null);
  const chosen = computed(() => {
    const list = plugins();
    return list.find((plugin) => plugin.id === chosenId()) ?? list[0] ?? null;
  });
  const declaredDraft = signal<Record<string, string> | null>(null);
  const draft = computed<Record<string, string>>(() => {
    const plugin = chosen();
    return declaredDraft() ?? (plugin ? defaultConfig(plugin) : {});
  });
  const name = signal("");
  const testing = signal(false);
  const saving = signal(false);
  const formError = signal<string | null>(null);
  const preview = signal<LivePreview | null>(null);
  const notice = signal<string | null>(null);
  const statuses = signal<Record<string, SourceStatus>>({});
  const checking = signal<string | null>(null);
  const wide = () => formFactor() !== "phone";

  const choose = (plugin: PluginInfo) => {
    chosenId.set(plugin.id);
    declaredDraft.set(defaultConfig(plugin));
    name.set("");
    preview.set(null);
    formError.set(null);
    notice.set(null);
  };

  const setField = (field: string, value: string) => {
    declaredDraft.set({ ...draft(), [field]: value });
    preview.set(null);
  };

  function configReady(plugin: PluginInfo, config: Record<string, string>): boolean {
    return (plugin.manifest.fields ?? []).every((field) => {
      if (field.kind === "bool" || field.kind === "select" || field.optional) return true;
      return (config[field.name] ?? "").trim().length > 0;
    });
  }

  async function testSource() {
    const plugin = chosen();
    if (!plugin) {
      formError.set(t("live.choose_plugin"));
      return;
    }
    const config = { ...draft() };
    if (!configReady(plugin, config)) {
      formError.set(t("live.need_fields"));
      return;
    }
    testing.set(true);
    formError.set(null);
    notice.set(null);
    preview.set(null);
    try {
      const playlist = await fetchLivePlaylist(plugin, config, undefined, { force: true });
      preview.set({
        plugin,
        config,
        name: name().trim() || plugin.name,
        playlist,
      });
    } catch (e) {
      formError.set(t("live.parse_failed", { reason: errorMessage(e) }));
    } finally {
      testing.set(false);
    }
  }

  function savePreview() {
    const current = preview();
    if (!current) return;
    if (hasDuplicateLiveSource(current.plugin.id, current.config)) {
      formError.set(t("live.duplicate"));
      return;
    }
    saving.set(true);
    const record: LiveSourceRecord = {
      id: `live-${Date.now().toString(36)}`,
      pluginId: current.plugin.id,
      name: current.name,
      config: current.config,
      addedAt: Date.now(),
    };
    addLiveSource(record);
    statuses.update((map) => ({
      ...map,
      [record.id]: {
        ok: true,
        channels: current.playlist.channels.length,
        groups: groupCount(current.playlist),
      },
    }));
    preview.set(null);
    declaredDraft.set(defaultConfig(current.plugin));
    name.set("");
    notice.set(t("live.saved", { name: record.name }));
    saving.set(false);
  }

  async function checkSource(record: LiveSourceRecord) {
    checking.set(record.id);
    try {
      const playlist = await fetchLiveSourcePlaylist(record, uiLanguage(), undefined, { force: true, allowStale: false });
      statuses.update((map) => ({
        ...map,
        [record.id]: {
          ok: true,
          channels: playlist.channels.length,
          groups: groupCount(playlist),
        },
      }));
    } catch (e) {
      statuses.update((map) => ({
        ...map,
        [record.id]: { ok: false, channels: 0, groups: 0, error: errorMessage(e) },
      }));
    } finally {
      checking.set(null);
    }
  }

  function openLive(record: LiveSourceRecord) {
    setLiveSelection({ sourceId: record.id, group: "", channel: "", line: 0 });
    selectRootTab("live");
  }

  async function remove(record: LiveSourceRecord) {
    const picked = await AlertDialog.show({
      title: t("live.delete_confirm", { name: record.name }),
      description: t("live.delete_description"),
      actions: [
        { id: "cancel", label: t("common.cancel"), role: "cancel" },
        { id: "delete", label: t("common.delete"), role: "destructive" },
      ],
    });
    if (picked.action === "delete") {
      removeLiveSource(record.id);
      forgetLiveSource(record.id);
      statuses.update((map) => {
        const next = { ...map };
        delete next[record.id];
        return next;
      });
    }
  }

  return (
    <Scroll class="flex-1">
      <View class={`flex-1 flex-col ${GAP.section} py-4`}>
        <View class={`flex-row items-center gap-2 ${gutterX()}`}>
          <If when={props.onBack}>
            {(onBack) => <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => onBack()()} />}
          </If>
          <View class="min-w-0 flex-1 flex-col">
            <Text class="text-[27px] font-bold text-foreground">{t("live.sources_title")}</Text>
            <Text class="text-[13px] text-muted-foreground">
              {t("live.added_count", { count: liveSources().length })}
            </Text>
          </View>
          <If when={liveSources().length > 0}>
            <Button
              label={t("live.open")}
              icon="tv"
              size="sm"
              variant="secondary"
              onPress={() => selectRootTab("live")}
            />
          </If>
        </View>

        <View class={`${gutterX()} ${wide() ? "flex-row items-start" : "flex-col"} ${GAP.section}`}>
          {/* configured live sources */}
          <View class={`${wide() ? "flex-1 min-w-0" : "w-full"} flex-col ${GAP.compact}`}>
            <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("live.sources_title")}</Text>
            <If
              when={liveSources().length > 0}
              else={
                <Card padded>
                  <Empty icon="tv" title={t("live.sources_empty")} description={t("live.sources_empty_hint")} />
                </Card>
              }
            >
              <View class={`flex-col ${GAP.element}`}>
                <Each of={liveSources()} key={(source) => source.id}>
                  {(source) => {
                    const plugin = () => livePluginOf(source(), uiLanguage());
                    const status = () => statuses()[source().id] ?? null;
                    return (
                      <Card padded>
                        <View class={`flex-col ${GAP.compact}`}>
                          <View class="flex-row items-center gap-3">
                            <View class="min-w-0 flex-1 flex-col gap-0.5">
                              <Text class="text-[16px] font-semibold text-foreground line-clamp-1">
                                {source().name}
                              </Text>
                              <Text class="text-[12px] text-muted-foreground line-clamp-1">
                                {plugin()?.name ?? t("live.plugin_missing")}
                              </Text>
                              <Text class="text-[12px] text-muted-foreground line-clamp-1">
                                {configSummary(source(), plugin())}
                              </Text>
                            </View>
                            <If when={checking() === source().id}>
                              <Spinner size="sm" tone="muted" />
                            </If>
                          </View>
                          <If when={status()}>
                            {(s) => (
                              <Text class={`text-[12px] ${s().ok ? "text-highlight" : "text-destructive"} line-clamp-2`}>
                                {s().ok
                                  ? t("live.status_ok", { channels: s().channels, groups: s().groups })
                                  : t("live.status_failed", { reason: s().error ?? "" })}
                              </Text>
                            )}
                          </If>
                          <View class="flex-row flex-wrap items-center gap-2">
                            <Button
                              label={t("live.open")}
                              icon="play"
                              size="sm"
                              variant="primary"
                              onPress={() => openLive(source())}
                            />
                            <Button
                              label={t("live.refresh")}
                              icon="refresh"
                              size="sm"
                              variant="secondary"
                              busy={checking() === source().id}
                              onPress={() => void checkSource(source())}
                            />
                            <Button
                              label={t("live.delete")}
                              icon="trash"
                              size="sm"
                              variant="danger"
                              onPress={() => void remove(source())}
                            />
                          </View>
                        </View>
                      </Card>
                    );
                  }}
                </Each>
              </View>
            </If>
          </View>

          {/* add live source */}
          <View class={`${wide() ? "flex-1 min-w-0" : "w-full"} flex-col ${GAP.compact}`}>
            <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("live.add")}</Text>
            <Card padded>
              <View class={`flex-col ${GAP.element}`}>
                <Text class="text-[13px] text-muted-foreground">{t("live.choose_plugin")}</Text>
                <If when={plugins().length > 0} else={<Empty icon="tv" title={t("live.no_plugins")} />}>
                  <View class="flex-row flex-wrap items-center gap-2">
                    <Each of={plugins()} key={(plugin) => plugin.id}>
                      {(plugin) => (
                        <Button
                          label={plugin().name}
                          size="sm"
                          variant={chosen()?.id === plugin().id ? "primary" : "secondary"}
                          onPress={() => choose(plugin())}
                        />
                      )}
                    </Each>
                  </View>
                </If>

                <If when={chosen() !== null}>
                  <View class={`flex-col ${GAP.compact}`}>
                    <Text class="text-[13px] text-muted-foreground">{t("live.config_hint")}</Text>
                    <Each of={chosen()?.manifest.fields ?? []} key={(field) => field.name}>
                      {(field) => (
                        <FieldEditor
                          field={field()}
                          value={draft()[field().name] ?? ""}
                          onChange={(next) => setField(field().name, next)}
                        />
                      )}
                    </Each>
                    <Text class="text-[13px] text-muted-foreground">{t("live.name")}</Text>
                    <Input
                      value={name()}
                      placeholder={t("live.name_placeholder")}
                      onChange={({ value }) => {
                        name.set(value);
                        preview.set(null);
                      }}
                      class="w-full rounded-(--radius) bg-secondary px-3 py-3 text-[15px] text-foreground"
                    />
                    <View class="flex-row items-center gap-2 pt-1">
                      <Button
                        label={testing() ? t("live.parsing") : t("live.test")}
                        icon="check"
                        variant="secondary"
                        busy={testing()}
                        onPress={() => void testSource()}
                      />
                      <If when={testing()}>
                        <Spinner size="sm" tone="muted" />
                      </If>
                    </View>
                    <If when={formError()}>{(msg) => <Text class="text-[13px] text-destructive">{msg()}</Text>}</If>
                  </View>
                </If>

                <If when={notice()}>
                  {(msg) => (
                    <View class="flex-row items-center gap-2 rounded-xl bg-secondary px-3 py-2">
                      <Text class="text-[13px] text-highlight">{msg()}</Text>
                    </View>
                  )}
                </If>

                <If when={preview() !== null}>
                  {(_value) => {
                    const current = (): LivePreview => preview()!;
                    return (
                      <View class={`flex-col ${GAP.compact} border-t border-border pt-3`}>
                        <Text class="text-[15px] font-semibold text-foreground">{t("live.preview_title")}</Text>
                        <Text class="text-[13px] text-muted-foreground">
                          {t("live.preview_summary", {
                            channels: current().playlist.channels.length,
                            groups: groupCount(current().playlist),
                          })}
                        </Text>
                        <View class="flex-row flex-wrap gap-1.5">
                          <Each
                            of={Array.from(new Set(current().playlist.channels.map((c) => c.group ?? "")))}
                            key={(group) => group}
                          >
                            {(group) => (
                              <Text class="rounded-full bg-secondary px-2.5 py-1 text-[12px] text-muted-foreground">
                                {group() || t("live.ungrouped")}
                              </Text>
                            )}
                          </Each>
                        </View>
                        <View class={`flex-col ${GAP.compact}`}>
                          <Each of={current().playlist.channels.slice(0, 8)} key={(channel) => `${channel.group ?? ""}:${channel.name}`}>
                            {(channel) => (
                              <View class="flex-row items-center justify-between gap-3">
                                <Text class="min-w-0 flex-1 text-[13px] text-foreground line-clamp-1">
                                  {channel().name}
                                </Text>
                                <Text class="text-[12px] text-muted-foreground line-clamp-1">
                                  {channel().group ?? t("live.ungrouped")}
                                </Text>
                              </View>
                            )}
                          </Each>
                          <If when={current().playlist.channels.length > 8}>
                            <Text class="text-[12px] text-muted-foreground">
                              {t("live.preview_more", { count: current().playlist.channels.length - 8 })}
                            </Text>
                          </If>
                        </View>
                        <View class="flex-row items-center gap-2 pt-1">
                          <Button
                            label={t("live.save")}
                            icon="plus"
                            variant="primary"
                            busy={saving()}
                            onPress={() => savePreview()}
                          />
                          <Button
                            label={t("live.edit")}
                            variant="ghost"
                            onPress={() => preview.set(null)}
                          />
                        </View>
                      </View>
                    );
                  }}
                </If>
              </View>
            </Card>
          </View>
        </View>
      </View>
      <If when={!wide()}>
        <TabBarSpacer />
      </If>
    </Scroll>
  );
}
