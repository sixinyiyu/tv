// Phone root layout: bottom tab bar (首页 / 直播 / 插件 / 设置); the home tab shows the dynamic home page or the
// selected content channel via RootContent.
import { t } from "../core/i18n";
import { rootTab, selectRootTab, type RootTab } from "../core/prefs";
import { Page, TabLayout, type TabItem } from "../components/ui";
import { RootContent } from "./RootContent";

const tabs = (): readonly TabItem<RootTab>[] => [
  { id: "home", label: t("main.home"), icon: "home" },
  { id: "music", label: t("music.title"), icon: "mic" },
  { id: "live", label: t("live.title"), icon: "tv" },
  { id: "plugins", label: t("plugins.title"), icon: "grid" },
  { id: "settings", label: t("settings.title"), icon: "gear" },
];

export function PhoneLayout() {
  return (
    <Page title={t("main.home")} bar="none">
      <TabLayout
        items={tabs()}
        selected={rootTab() === "live" ? "live" : rootTab() === "music" ? "music" : rootTab() === "plugins" ? "plugins" : rootTab() === "settings" ? "settings" : "home"}
        onSelect={(id) => selectRootTab(id)}
      >
        <RootContent />
      </TabLayout>
    </Page>
  );
}
