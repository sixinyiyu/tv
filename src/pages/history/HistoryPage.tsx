// 观看历史页: watch history persisted from the player's progress events; selecting an entry opens its
// detail page, or the history can be cleared. The rows use the virtualized native list.
import { List, Text, View } from "nsh";
import { AppImage } from "../../components/AppImage";
import { AlertDialog } from "nsh/base";
import {
  Button,
  Card,
  Empty,
  formFactor,
  GAP,
  gutter,
  gutterX,
  IconButton,
  Pressable,
  TabBarSpacer,
} from "../../components/ui";
import { t } from "../../core/i18n";
import { clearHistory, watchHistory } from "../../core/playback/history";
import { selectRootTab } from "../../core/prefs";
import { nav } from "../../router";

export function HistoryPage() {
  const phone = () => formFactor() === "phone";

  const open = (pluginId: string, mediaId: string, title: string) => {
    if (pluginId && mediaId) nav.openDetail(pluginId, mediaId, title);
  };

  const clearAll = async () => {
    const picked = await AlertDialog.show({
      title: t("history.clear_confirm"),
      description: t("history.clear_description"),
      actions: [
        { id: "cancel", label: t("common.cancel"), role: "cancel" },
        { id: "clear", label: t("history.clear"), role: "destructive" },
      ],
    });
    if (picked.action === "clear") clearHistory();
  };

  return (
    <View class="min-h-0 flex-1 flex-col">
      <View class={`flex-row items-center gap-2 ${gutterX()} pb-2 pt-4`}>
        <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => selectRootTab("home")} />
        <Text class="flex-1 text-[27px] font-bold text-foreground">{t("history.title")}</Text>
        <If when={watchHistory().length > 0}>
          <Button label={t("history.clear")} icon="trash" size="sm" variant="danger" onPress={() => void clearAll()} />
        </If>
      </View>

      <If
        when={watchHistory().length > 0}
        else={
          <View class="flex-1 items-center justify-center">
            <Empty icon="history" title={t("history.empty")} />
          </View>
        }
      >
        <List
          class="flex-1"
          each={watchHistory()}
          keyExtractor={(entry) => entry.key}
          estimatedItemSize={108}
          contentStyle={{
            paddingHorizontal: gutter(),
            paddingTop: 4,
            paddingBottom: 24,
            rowGap: 12,
          }}
          footer={() => <If when={phone()}><TabBarSpacer /></If>}
        >
          {(entry) => {
            const pct = () => {
              const e = entry();
              return e.duration > 0 ? Math.min(100, Math.max(0, (e.progress / e.duration) * 100)) : 0;
            };
            return (
              <Pressable
                onPress={() => open(entry().pluginId, entry().mediaId, entry().title)}
                accessibilityLabel={entry().title}
                class="rounded-(--radius)"
              >
                <Card padded>
                  <View class="flex-row items-center gap-4">
                    <View class="relative w-[160px] h-[90px] shrink-0 overflow-hidden rounded-(--radius) bg-secondary">
                      <If when={entry().backdrop ?? entry().poster ?? null}>
                        {(src) => (
                          <AppImage src={src()} style={{ objectFit: "cover" }} class="w-full h-full" />
                        )}
                      </If>
                      <If when={entry().duration > 0}>
                        <View class="absolute inset-x-0 bottom-0 h-1 bg-foreground/20">
                          <View class="h-full bg-primary" style={{ width: `${pct()}%` }} />
                        </View>
                      </If>
                    </View>
                    <View class={`min-w-0 flex-1 flex-col ${GAP.tight}`}>
                      <Text class="text-[17px] font-semibold text-foreground line-clamp-1">{entry().title}</Text>
                      <If when={entry().episodeName ?? null}>
                        {(episode) => (
                          <Text class="text-[13px] text-muted-foreground line-clamp-1">
                            {t("history.continue", { episode: episode() })}
                          </Text>
                        )}
                      </If>
                      <If when={entry().duration > 0}>
                        <Text class="text-[12px] text-muted-foreground">
                          {`${Math.floor(entry().progress / 60)}:${String(Math.floor(entry().progress % 60)).padStart(2, "0")} / ${Math.floor(entry().duration / 60)}:${String(Math.floor(entry().duration % 60)).padStart(2, "0")}`}
                        </Text>
                      </If>
                    </View>
                    <Text class="text-[13px] text-primary">{t("history.open")} →</Text>
                  </View>
                </Card>
              </Pressable>
            );
          }}
        </List>
      </If>
    </View>
  );
}
