// 音乐源管理: list configured music sources (music plugins), add/test/delete an instance, and jump
// to the music page.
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
} from "../../components/ui";
import { t, uiLanguage } from "../../core/i18n";
import { errorMessage } from "../../core/lib";
import {
  addMusicSource,
  hasDuplicateMusicSource,
  musicPluginOf,
  musicPlugins,
  musicSources,
  onlineLyricsPref,
  removeMusicSource,
  searchMusicSource,
  setOnlineLyricsPref,
  validateMusicSource,
  type MusicSourceRecord,
} from "../../core/music";
import type { PluginInfo } from "../../core/plugins";
import { selectRootTab } from "../../core/prefs";

interface SourceStatus {
  ok: boolean;
  count: number;
  error?: string;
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

function configSummary(record: MusicSourceRecord, plugin: PluginInfo | null): string {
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

export function MusicSourcesPage(props: { onBack?: () => void }) {
  const plugins = computed(() => musicPlugins(uiLanguage()));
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
  const notice = signal<string | null>(null);
  const previewCount = signal<number | null>(null);
  const statuses = signal<Record<string, SourceStatus>>({});
  const checking = signal<string | null>(null);
  const wide = () => formFactor() !== "phone";

  const choose = (plugin: PluginInfo) => {
    chosenId.set(plugin.id);
    declaredDraft.set(defaultConfig(plugin));
    name.set("");
    previewCount.set(null);
    formError.set(null);
    notice.set(null);
  };

  const setField = (field: string, value: string) => {
    declaredDraft.set({ ...draft(), [field]: value });
    previewCount.set(null);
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
      formError.set(t("music.choose_plugin"));
      return;
    }
    const config = { ...draft() };
    if (!configReady(plugin, config)) {
      formError.set(t("music.need_fields"));
      return;
    }
    testing.set(true);
    formError.set(null);
    notice.set(null);
    previewCount.set(null);
    try {
      await validateMusicSource(plugin, config);
      const page = await searchMusicSource(plugin, config, "周杰伦", 1);
      previewCount.set((page.items ?? []).length);
    } catch (e) {
      formError.set(t("music.test_failed", { reason: errorMessage(e) }));
    } finally {
      testing.set(false);
    }
  }

  function savePreview() {
    const plugin = chosen();
    if (!plugin) return;
    const config = { ...draft() };
    if (!configReady(plugin, config)) {
      formError.set(t("music.need_fields"));
      return;
    }
    if (hasDuplicateMusicSource(plugin.id, config)) {
      formError.set(t("music.duplicate"));
      return;
    }
    saving.set(true);
    const record: MusicSourceRecord = {
      id: `music-${Date.now().toString(36)}`,
      pluginId: plugin.id,
      name: name().trim() || plugin.name,
      config,
      addedAt: Date.now(),
    };
    addMusicSource(record);
    statuses.update((map) => ({
      ...map,
      [record.id]: { ok: true, count: previewCount() ?? 0 },
    }));
    declaredDraft.set(defaultConfig(plugin));
    name.set("");
    previewCount.set(null);
    notice.set(t("music.saved", { name: record.name }));
    saving.set(false);
  }

  async function checkSource(record: MusicSourceRecord) {
    checking.set(record.id);
    try {
      const plugin = musicPluginOf(record, uiLanguage());
      if (!plugin) throw new Error(t("music.plugin_missing"));
      const page = await searchMusicSource(plugin, record.config, "周杰伦", 1);
      statuses.update((map) => ({
        ...map,
        [record.id]: { ok: true, count: (page.items ?? []).length },
      }));
    } catch (e) {
      statuses.update((map) => ({
        ...map,
        [record.id]: { ok: false, count: 0, error: errorMessage(e) },
      }));
    } finally {
      checking.set(null);
    }
  }

  async function remove(record: MusicSourceRecord) {
    const picked = await AlertDialog.show({
      title: t("music.delete_confirm", { name: record.name }),
      description: t("music.delete_description"),
      actions: [
        { id: "cancel", label: t("common.cancel"), role: "cancel" },
        { id: "delete", label: t("common.delete"), role: "destructive" },
      ],
    });
    if (picked.action === "delete") {
      removeMusicSource(record.id);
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
            <Text class="text-[27px] font-bold text-foreground">{t("music.sources_title")}</Text>
            <Text class="text-[13px] text-muted-foreground">
              {t("music.added_count", { count: musicSources().length })}
            </Text>
          </View>
          <If when={musicSources().length > 0}>
            <Button
              label={t("music.open")}
              icon="play"
              size="sm"
              variant="secondary"
              onPress={() => selectRootTab("music")}
            />
          </If>
        </View>

        <View class={gutterX()}>
          <Card padded>
            <View class="flex-row items-center justify-between gap-4">
              <View class="min-w-0 flex-1 flex-col gap-0.5">
                <Text class="text-[15px] font-semibold text-foreground">{t("music.online_lyrics")}</Text>
                <Text class="text-[12px] text-muted-foreground">{t("music.online_lyrics_hint")}</Text>
              </View>
              <Button
                label={onlineLyricsPref() ? t("plugins.enabled") : t("plugins.disabled")}
                icon={onlineLyricsPref() ? "check" : "close"}
                size="sm"
                variant={onlineLyricsPref() ? "primary" : "secondary"}
                onPress={() => setOnlineLyricsPref(!onlineLyricsPref())}
              />
            </View>
          </Card>
        </View>

        <View class={`${gutterX()} ${wide() ? "flex-row items-start" : "flex-col"} ${GAP.section}`}>
          {/* configured music sources */}
          <View class={`${wide() ? "flex-1 min-w-0" : "w-full"} flex-col ${GAP.compact}`}>
            <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("music.sources_title")}</Text>
            <If
              when={musicSources().length > 0}
              else={
                <Card padded>
                  <Empty icon="mic" title={t("music.sources_empty")} description={t("music.sources_empty_hint")} />
                </Card>
              }
            >
              <View class={`flex-col ${GAP.element}`}>
                <Each of={musicSources()} key={(source) => source.id}>
                  {(source) => {
                    const plugin = () => musicPluginOf(source(), uiLanguage());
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
                                {plugin()?.name ?? t("music.plugin_missing")}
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
                                  ? t("music.status_ok", { count: s().count })
                                  : t("music.status_failed", { reason: s().error ?? "" })}
                              </Text>
                            )}
                          </If>
                          <View class="flex-row flex-wrap items-center gap-2">
                            <Button
                              label={t("music.open")}
                              icon="play"
                              size="sm"
                              variant="primary"
                              onPress={() => selectRootTab("music")}
                            />
                            <Button
                              label={t("music.refresh")}
                              icon="refresh"
                              size="sm"
                              variant="secondary"
                              busy={checking() === source().id}
                              onPress={() => void checkSource(source())}
                            />
                            <Button
                              label={t("music.delete")}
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

          {/* add music source */}
          <View class={`${wide() ? "flex-1 min-w-0" : "w-full"} flex-col ${GAP.compact}`}>
            <Text class="px-1 text-[15px] font-semibold text-muted-foreground">{t("music.add")}</Text>
            <Card padded>
              <View class={`flex-col ${GAP.element}`}>
                <Text class="text-[13px] text-muted-foreground">{t("music.choose_plugin")}</Text>
                <If when={plugins().length > 0} else={<Empty icon="mic" title={t("music.no_plugins")} />}>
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
                    <Text class="text-[13px] text-muted-foreground">{t("music.config_hint")}</Text>
                    <Each of={chosen()?.manifest.fields ?? []} key={(field) => field.name}>
                      {(field) => (
                        <FieldEditor
                          field={field()}
                          value={draft()[field().name] ?? ""}
                          onChange={(next) => setField(field().name, next)}
                        />
                      )}
                    </Each>
                    <Text class="text-[13px] text-muted-foreground">{t("music.name")}</Text>
                    <Input
                      value={name()}
                      placeholder={t("music.name_placeholder")}
                      onChange={({ value }) => {
                        name.set(value);
                        previewCount.set(null);
                      }}
                      class="w-full rounded-(--radius) bg-secondary px-3 py-3 text-[15px] text-foreground"
                    />
                    <If when={previewCount()}>
                      {(count) => (
                        <Text class="text-[12px] text-highlight">{t("music.test_ok", { count: count() })}</Text>
                      )}
                    </If>
                    <If when={formError()}>
                      {(error) => <Text class="text-[12px] text-destructive">{error()}</Text>}
                    </If>
                    <If when={notice()}>
                      {(text) => <Text class="text-[12px] text-highlight">{text()}</Text>}
                    </If>
                    <View class="flex-row items-center gap-2 pt-1">
                      <Button
                        label={testing() ? t("music.testing") : t("music.test")}
                        icon="check"
                        variant="secondary"
                        busy={testing()}
                        onPress={() => void testSource()}
                      />
                      <Button
                        label={t("common.save")}
                        icon="plus"
                        variant="primary"
                        busy={saving()}
                        onPress={savePreview}
                      />
                    </View>
                  </View>
                </If>
              </View>
            </Card>
          </View>
        </View>
      </View>
    </Scroll>
  );
}
