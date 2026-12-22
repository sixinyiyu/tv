import { Scroll, Text, View } from "nsh";
import { SectionCard } from "../../components";
import { t } from "../../core/i18n";
import { GAP, PAD_X, TabBarSpacer } from "../../components/ui";
import { HOME_SECTIONS } from "./logic";

export function HomePage() {
  return (
    <Scroll class="flex-1">
      <View class={`flex-1 ${GAP.section} ${PAD_X.container} py-4`}>
        <Text class="text-[22px] font-bold text-foreground">{t("main.home")}</Text>
        <View class={`flex-col ${GAP.compact}`}>
          <Each of={HOME_SECTIONS} key={(section) => section.id}>
            {(section) => <SectionCard title={section().title} />}
          </Each>
        </View>
        <TabBarSpacer />
      </View>
    </Scroll>
  );
}
