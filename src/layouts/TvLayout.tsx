// TV (10-foot) root layout: top channel navigation (remote-focusable) above the content area.
import { View } from "nsh";
import { TopNav } from "../components/RootNav";
import { Page } from "../components/ui";
import { t } from "../core/i18n";
import { activeChannel, rootTab } from "../core/prefs";
import { RootContent } from "./RootContent";

export function rootPageTitle(): string {
  if (rootTab() === "live") return t("live.title");
  if (rootTab() === "music") return t("music.title");
  if (rootTab() === "plugins") return t("plugins.title");
  if (rootTab() === "settings") return t("settings.title");
  if (activeChannel() === "home") return t("main.home");
  return t("channels.title");
}

export function TvLayout() {
  return (
    <Page title={rootPageTitle()} bar="none">
      <View class="flex-1 flex-col">
        <TopNav />
        <RootContent />
      </View>
    </Page>
  );
}
