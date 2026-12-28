// 收藏页: media added from a detail page, persisted in `ntv.favorites.v1`; selecting an entry opens its
// detail page and the heart button removes it from the list.
import { List, Text, View } from "nsh";
import { AlertDialog } from "nsh/base";
import { AppImage } from "../../components/AppImage";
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
import { t, uiLanguage } from "../../core/i18n";
import { clearFavorites, favoriteItems, removeFavorite, type FavoriteRecord } from "../../core/library/favorites";
import { findPluginById, homeCatalog } from "../../core/plugins";
import { selectRootTab } from "../../core/prefs";
import { nav } from "../../router";

function favoriteMeta(record: FavoriteRecord): string {
  const media = record.media;
  const rating = typeof media.rating === "number" && Number.isFinite(media.rating) ? media.rating.toFixed(1) : null;
  return [media.year, rating].filter(Boolean).join(" · ");
}

export function FavoritesPage() {
  const phone = () => formFactor() === "phone";

  const open = async (record: FavoriteRecord) => {
    const pluginId = record.pluginId ?? homeCatalog(uiLanguage())?.id ?? "";
    if (!pluginId || !findPluginById(uiLanguage(), pluginId)) {
      const picked = await AlertDialog.show({
        title: t("favorites.unavailable_title"),
        description: pluginId
          ? t("favorites.unavailable_description", { title: record.media.title })
          : t("favorites.no_source"),
        actions: [
          { id: "cancel", label: t("common.cancel"), role: "cancel" },
          { id: "remove", label: t("common.remove"), role: "destructive" },
        ],
      });
      if (picked.action === "remove") removeFavorite(record.media.id);
      return;
    }
    nav.openDetail(pluginId, record.media.id, record.media.title);
  };

  const clearAll = async () => {
    const picked = await AlertDialog.show({
      title: t("favorites.clear_confirm"),
      actions: [
        { id: "cancel", label: t("common.cancel"), role: "cancel" },
        { id: "clear", label: t("favorites.clear"), role: "destructive" },
      ],
    });
    if (picked.action === "clear") clearFavorites();
  };

  return (
    <View class="min-h-0 flex-1 flex-col">
      <View class={`flex-row items-center gap-2 ${gutterX()} pb-2 pt-4`}>
        <IconButton icon="back" label={t("common.back")} variant="ghost" onPress={() => selectRootTab("home")} />
        <Text class="flex-1 text-[27px] font-bold text-foreground">{t("favorites.title")}</Text>
        <If when={favoriteItems().length > 0}>
          <Button label={t("favorites.clear")} icon="trash" size="sm" variant="danger" onPress={() => void clearAll()} />
        </If>
      </View>

      <If
        when={favoriteItems().length > 0}
        else={
          <View class="flex-1 items-center justify-center">
            <Empty icon="heart" title={t("favorites.empty")} />
          </View>
        }
      >
        <List
          class="flex-1"
          each={favoriteItems()}
          keyExtractor={(record) => record.media.id}
          estimatedItemSize={132}
          contentStyle={{
            paddingHorizontal: gutter(),
            paddingTop: 4,
            paddingBottom: 24,
            rowGap: 12,
          }}
          footer={() => <If when={phone()}><TabBarSpacer /></If>}
        >
          {(record) => {
            const media = () => record().media;
            return (
              <Card padded>
                <View class="flex-row items-center gap-4">
                  <Pressable
                    onPress={() => void open(record())}
                    accessibilityLabel={media().title}
                    class="min-w-0 flex-1 rounded-(--radius)"
                  >
                    <View class="flex-row items-center gap-4">
                      <View class="w-[96px] h-[132px] shrink-0 overflow-hidden items-center justify-center rounded-(--radius) bg-secondary">
                        <If when={media().poster ?? media().backdrop ?? null}>
                          {(src) => (
                            <AppImage src={src()} style={{ objectFit: "cover" }} class="w-full h-full" />
                          )}
                        </If>
                      </View>
                      <View class={`min-w-0 flex-1 flex-col ${GAP.tight}`}>
                        <Text class="text-[17px] font-semibold text-foreground line-clamp-2">{media().title}</Text>
                        <If when={favoriteMeta(record())}>
                          {(meta) => <Text class="text-[13px] text-muted-foreground line-clamp-1">{meta()}</Text>}
                        </If>
                        <If when={media().overview ?? null}>
                          {(overview) => <Text class="text-[13px] text-muted-foreground line-clamp-2">{overview()}</Text>}
                        </If>
                      </View>
                    </View>
                  </Pressable>
                  <IconButton
                    icon="heart"
                    label={t("favorites.remove_label", { name: media().title })}
                    tone="highlight"
                    variant="ghost"
                    onPress={() => removeFavorite(media().id)}
                  />
                </View>
              </Card>
            );
          }}
        </List>
      </If>
    </View>
  );
}
