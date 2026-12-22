import { signal } from "nsh";
import { t } from "../../core/i18n";
import { Page, TabLayout, TabPane, type TabItem } from "../../design";
import { HomePage } from "../../modules/home/HomePage";
import { SettingsPage } from "../../modules/settings/SettingsPage";

type TabId = "home" | "settings";

const tabs = (): readonly TabItem<TabId>[] => [
  { id: "home", label: t("main.home"), icon: "home" },
  { id: "settings", label: t("settings.title"), icon: "gear" },
];

export function PhoneShell() {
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
