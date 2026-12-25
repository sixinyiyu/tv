// Bottom-of-content marker shared by home rows and paginated catalog/channel grids.
import { Text, View } from "nsh";
import { t } from "../core/i18n";

export function EndOfList(props: { show?: boolean }) {
  return (
    <If when={props.show ?? true}>
      <View class="flex-col items-center gap-2 py-6" accessibilityElementsHidden>
        <View class="h-px w-16 bg-border" />
        <Text class="text-[12px] text-muted-foreground">{t("common.no_more")}</Text>
      </View>
    </If>
  );
}
