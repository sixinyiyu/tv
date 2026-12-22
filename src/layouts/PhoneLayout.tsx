import { signal } from "nsh";
import { t } from "../core/i18n";
import { HomePage } from "../pages/home/HomePage";
import { SettingsPage } from "../pages/settings/SettingsPage";
import { Page, TabLayout, TabPane, type TabItem } from "../components/ui";

type TabId = "home" | "settings";

const tabs = (): readonly TabItem<TabId>[] => [
  { id: "home", label: t("main.home"), icon: "home" },
  { id: "settings", label: t("settings.title"), icon: "gear" },
];

export function PhoneLayout() {
  const tab = signal<TabId>("home");
  return (
    <Page title={t("main.home")} bar="none">
      <TabLayout items={tabs()} selected={tab()} onSelect={(id) => tab.set(id)}>
        <TabPane active={tab() === "home"}>
          <HomePage />
        </TabPane>
        <TabPane active={tab() === "settings"}>
          <SettingsPage />
        </TabPane>
      </TabLayout>
    </Page>
  );
}
