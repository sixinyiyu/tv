// 播放源管理: list the configured playback sources (MacCMS / WebDAV / remote source plugins), add one
// by picking a source plugin, filling its `@field` instance config, testing it with Sources.validate()
// and saving it locally, or delete an existing one.
import { computed, Scroll, signal, Text, View } from "nsh";
import { AlertDialog, Input } from "nsh/base";
import type { ConfigField } from "ntv-native";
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
import type { PluginInfo } from "../../core/plugins";
import {
  createPlaybackSource,
  deletePlaybackSource,
  deleteTvBoxTopic,
  importTvBoxConfig,
  playbackSources,
  sourcePlugin,
  sourcePlugins,
  tvboxTopics,
  type PlaybackSourceRecord,
  type TvBoxImportResult,
  type TvBoxTopicRecord,
} from "../../core/sources";
import { nav } from "../../router";

function FieldEditor(props: { pluginId: string; field: ConfigField; value: string; onChange: (next: string) => void }) {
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

function configSummary(record: PlaybackSourceRecord, plugin: PluginInfo | null): string {
  const secretFields = new Set(
    (plugin?.manifest.fields ?? []).filter((field) => field.kind === "secret").map((field) => field.name),
  );
  const first = Object.entries(record.config).find(([, value]) => value.trim().length > 0);
  if (!first) return record.pluginId;
  const [key, value] = first;
  return `${key}: ${secretFields.has(key) ? "••••••••" : value}`;
}

export function SourcesPage(props: { onBack?: () => void }) {
  const plugins = computed(() => sourcePlugins(uiLanguage()));
  const chosenId = signal<string | null>(null);
  const chosen = computed(() => plugins().find((plugin) => plugin.id === chosenId()) ?? null);
  const draft = signal<Record<string, string>>({});
  const name = signal("");
  const busy = signal(false);
  const error = signal<string | null>(null);
  const tvboxUrl = signal("");
  const tvboxBusy = signal(false);
  const tvboxError = signal<string | null>(null);
  const tvboxResult = signal<TvBoxImportResult | null>(null);
  const wide = () => formFactor() !== "phone";

  const choose = (plugin: PluginInfo) => {
    chosenId.set(plugin.id);
    const next: Record<string, string> = {};
    for (const field of plugin.manifest.fields ?? []) {
      if (field.kind === "select") next[field.name] = field.options[0]?.value ?? "";
      else if (field.kind === "bool") next[field.name] = "false";
      else next[field.name] = "";
    }
    draft.set(next);
    name.set("");
    error.set(null);
  };

  const setField = (field: string, value: string) => {
    draft.update((current) => ({ ...current, [field]: value }));
  };

  async function save() {
    const plugin = chosen();
    if (!plugin) {
      error.set(t("sources.choose_plugin"));
      return;
    }
    busy.set(true);
    error.set(null);
    try {
      await createPlaybackSource(plugin, name(), draft());
      chosenId.set(null);
      draft.set({});
      name.set("");
    } catch (e) {
      const msg = errorMessage(e);
      error.set(msg === "duplicate" ? t("sources.duplicate") : t("sources.test_failed", { reason: msg }));
    } finally {
      busy.set(false);
    }
  }

  async function importTvBox() {
    const target = tvboxUrl().trim();
    if (!target) {
      tvboxError.set(t("sources.tvbox_need_url"));
      return;
    }
    tvboxBusy.set(true);
    tvboxError.set(null);
    tvboxResult.set(null);
    try {
      const result = await importTvBoxConfig(target, uiLanguage());
      tvboxResult.set(result);
      if (result.added > 0) tvboxUrl.set("");
      if (result.topicId) nav.openTvBoxTopic(result.topicId);
    } catch (e) {
      tvboxError.set(t("sources.tvbox_failed", { reason: errorMessage(e) }));
    } finally {
      tvboxBusy.set(false);
    }
  }

  async function removeTopic(topic: TvBoxTopicRecord) {
    const picked = await AlertDialog.show({
      title: t("sources.tvbox_topic_delete_confirm", { name: topic.name }),
      description: t("sources.tvbox_topic_delete_description"),
      actions: [
        { id: "cancel", label: t("common.cancel"), role: "cancel" },
        { id: "delete", label: t("common.delete"), role: "destructive" },
      ],
    });
    if (picked.action === "delete") deleteTvBoxTopic(topic.id);
  }

  async function remove(record: PlaybackSourceRecord) {
    const picked = await AlertDialog.show({
      title: t("sources.delete_confirm", { name: record.name }),
      description: t("sources.delete_description"),
      actions: [
        { id: "cancel", label: t("common.cancel"), role: "cancel" },
        { id: "delete", label: t("common.delete"), role: "destructive" },
      ],
    });
    if (picked.action === "delete") deletePlaybackSource(record.id);
  }

  return (
    <Scroll class="flex-1">
      <View class={`flex-1 flex-col ${GAP.section} py-4`}>
        <View class={`flex-row items-center gap-2 ${gutterX()}`}>
          <If when={props.onBack}>
            {(onBack) => <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => onBack()()} />}
          </If>
          <View class="min-w-0 flex-1 flex-col">
            <Text class="text-[27px] font-bold text-foreground">{t("sources.title")}</Text>
            <Text class="text-[13px] text-muted-foreground">{t("sources.added_count", { count: playbackSources().length })}</Text>
          </View>
        </View>

        <View class={`${gutterX()} ${wide() ? "flex-row items-start" : "flex-col"} ${GAP.section}`}>
          {/* configured sources */}
          <View class={`${wide() ? "flex-1 min-w-0" : "w-full"} flex-col ${GAP.compact}`}>
            <If when={tvboxTopics().length > 0}>
              <View class={`flex-col ${GAP.compact}`}>
                <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("sources.tvbox_topics")}</Text>
                <Each of={tvboxTopics()} key={(topic) => topic.id}>
                  {(topic) => (
                    <Card padded>
                      <View class="flex-row items-center gap-3">
                        <View class="min-w-0 flex-1 flex-col gap-0.5">
                          <Text class="text-[15px] font-semibold text-foreground line-clamp-1">{topic().name}</Text>
                          <Text class="text-[12px] text-muted-foreground line-clamp-1">
                            {topic().hasLive
                              ? t("sources.tvbox_topic_live", { count: topic().lives.length })
                              : t("sources.tvbox_topic_no_live")}
                          </Text>
                        </View>
                        <Button
                          label={t("sources.tvbox_topic_open")}
                          size="sm"
                          variant="secondary"
                          onPress={() => nav.openTvBoxTopic(topic().id)}
                        />
                        <Button
                          label={t("sources.delete")}
                          icon="trash"
                          size="sm"
                          variant="danger"
                          onPress={() => void removeTopic(topic())}
                        />
                      </View>
                    </Card>
                  )}
                </Each>
              </View>
            </If>
            <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("sources.title")}</Text>
            <If
              when={playbackSources().length > 0}
              else={
                <Card padded>
                  <Empty icon="server" title={t("sources.empty")} />
                </Card>
              }
            >
              <View class={`flex-col ${GAP.element}`}>
                <Each of={playbackSources()} key={(source) => source.id}>
                  {(source) => {
                    const plugin = () => sourcePlugin(source(), uiLanguage());
                    return (
                      <Card padded>
                        <View class="flex-row items-center gap-3">
                          <View class="min-w-0 flex-1 flex-col gap-0.5">
                            <Text class="text-[16px] font-semibold text-foreground line-clamp-1">{source().name}</Text>
                            <Text class="text-[12px] text-muted-foreground line-clamp-1">
                              {plugin()?.name ?? t("sources.plugin_deleted", { id: source().pluginId })}
                            </Text>
                            <Text class="text-[12px] text-muted-foreground line-clamp-1">{configSummary(source(), plugin())}</Text>
                          </View>
                          <Button
                            label={t("sources.delete")}
                            icon="trash"
                            size="sm"
                            variant="danger"
                            onPress={() => void remove(source())}
                          />
                        </View>
                      </Card>
                    );
                  }}
                </Each>
              </View>
            </If>
          </View>

          {/* add source */}
          <View class={`${wide() ? "flex-1 min-w-0" : "w-full"} flex-col ${GAP.compact}`}>
            <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("sources.add")}</Text>
            <Card padded>
              <View class={`flex-col ${GAP.element}`}>
                <Text class="text-[13px] text-muted-foreground">{t("sources.choose_plugin")}</Text>
                <If
                  when={plugins().length > 0}
                  else={<Empty icon="server" title={t("sources.no_plugins")} />}
                >
                  <View class="flex-row flex-wrap items-center gap-2">
                    <Each of={plugins()} key={(plugin) => plugin.id}>
                      {(plugin) => (
                        <Button
                          label={plugin().name}
                          size="sm"
                          variant={chosenId() === plugin().id ? "primary" : "secondary"}
                          onPress={() => choose(plugin())}
                        />
                      )}
                    </Each>
                  </View>
                </If>

                <If when={chosen() !== null}>
                  <View class={`flex-col ${GAP.compact}`}>
                    <Text class="text-[13px] text-muted-foreground">{t("sources.config_hint")}</Text>
                    <Each of={chosen()?.manifest.fields ?? []} key={(field) => field.name}>
                      {(field) => (
                        <FieldEditor
                          pluginId={chosen()?.id ?? ""}
                          field={field()}
                          value={draft()[field().name] ?? ""}
                          onChange={(next) => setField(field().name, next)}
                        />
                      )}
                    </Each>
                    <Text class="text-[13px] text-muted-foreground">{t("sources.name")}</Text>
                    <Input
                      value={name()}
                      placeholder={t("sources.name_placeholder")}
                      onChange={({ value }) => name.set(value)}
                      class="w-full rounded-(--radius) bg-secondary px-3 py-3 text-[15px] text-foreground"
                    />
                    <View class="flex-row items-center gap-2 pt-1">
                      <Button
                        label={busy() ? t("sources.testing") : t("sources.test_save")}
                        icon="check"
                        variant="primary"
                        busy={busy()}
                        onPress={() => void save()}
                      />
                      <If when={busy()}>
                        <Spinner size="sm" tone="muted" />
                      </If>
                    </View>
                    <If when={error()}>{(msg) => <Text class="text-[13px] text-destructive">{msg()}</Text>}</If>
                  </View>
                </If>

                <View class={`flex-col ${GAP.compact} border-t border-border pt-3`}>
                  <Text class="text-[15px] font-semibold text-foreground">{t("sources.tvbox_title")}</Text>
                  <Text class="text-[13px] text-muted-foreground">{t("sources.tvbox_hint")}</Text>
                  <Input
                    value={tvboxUrl()}
                    placeholder={t("sources.tvbox_placeholder")}
                    onChange={({ value }) => tvboxUrl.set(value)}
                    class="w-full rounded-(--radius) bg-secondary px-3 py-3 text-[15px] text-foreground"
                  />
                  <View class="flex-row items-center gap-2">
                    <Button
                      label={tvboxBusy() ? t("sources.tvbox_importing") : t("sources.tvbox_import")}
                      icon="download"
                      size="sm"
                      variant="secondary"
                      busy={tvboxBusy()}
                      onPress={() => void importTvBox()}
                    />
                    <If when={tvboxBusy()}>
                      <Spinner size="sm" tone="muted" />
                    </If>
                  </View>
                  <If when={tvboxError()}>{(msg) => <Text class="text-[13px] text-destructive">{msg()}</Text>}</If>
                  <If when={tvboxResult()}>
                    {(result) => (
                      <View class="flex-col gap-0.5">
                        <Text class="text-[13px] text-foreground">
                          {t("sources.tvbox_result", {
                            added: result().added,
                            duplicates: result().duplicates,
                            failed: result().failed.length,
                            skipped: result().skipped,
                          })}
                        </Text>
                        <If when={result().storeFailures.length > 0}>
                          <Text class="text-[12px] text-muted-foreground">
                            {t("sources.tvbox_store_failures", { count: result().storeFailures.length })}
                          </Text>
                        </If>
                        <If when={result().failed.length > 0}>
                          <Text class="text-[12px] text-muted-foreground line-clamp-2">
                            {t("sources.tvbox_failed_names", {
                              names: result().failed.slice(0, 3).map((item) => item.name).join("、"),
                            })}
                          </Text>
                        </If>
                        <If when={result().hasLive}>
                          <Text class="text-[12px] text-muted-foreground">
                            {t("sources.tvbox_topic_live", { count: result().liveCount })}
                          </Text>
                        </If>
                        <If when={result().topicId}>
                          {(topicId) => (
                            <View class="pt-1">
                              <Button
                                label={t("sources.tvbox_topic_open")}
                                size="sm"
                                variant="primary"
                                onPress={() => nav.openTvBoxTopic(topicId())}
                              />
                            </View>
                          )}
                        </If>
                      </View>
                    )}
                  </If>
                </View>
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
