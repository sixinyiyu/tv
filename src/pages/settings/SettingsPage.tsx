import { appInfo, Text, View } from "nsh";
import { t } from "../../core/i18n";
import { Card, GAP, PageBody, SectionHeader } from "../../components/ui";

export function SettingsPage() {
  const version = appInfo().version ?? "";
  return (
    <PageBody class={GAP.section}>
      <SectionHeader title={t("settings.title")} />
      <Card padded>
        <View class={GAP.compact}>
          <Text class="text-[15px] font-semibold text-foreground">{appInfo().name ?? "NTV"}</Text>
          {version ? <Text class="text-[13px] text-muted-foreground">{t("about.version", { version })}</Text> : null}
        </View>
      </Card>
    </PageBody>
  );
}
