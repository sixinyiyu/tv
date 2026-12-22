import { Scroll, Text, View } from "nsh";
import { t } from "../../core/i18n";
import { Card, GAP, PAD_X, SectionHeader, TabBarSpacer } from "../../design";
import { HOME_SECTIONS } from "./logic";

export function HomePage() {
  return (
    <Scroll class="flex-1">
      <View class={`flex-1 ${GAP.section} ${PAD_X.container} py-4`}>
        <Text class="text-[22px] font-bold text-foreground">{t("main.home")}</Text>
        <View class={`flex-col ${GAP.compact}`}>
          <Each of={HOME_SECTIONS} key={(section) => section.id}>
            {(section) => (
              <Card padded>
                <SectionHeader title={section().title} />
              </Card>
            )}
          </Each>
        </View>
        <TabBarSpacer />
      </View>
    </Scroll>
  );
}
