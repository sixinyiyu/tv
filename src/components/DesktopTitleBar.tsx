// The app-owned title bar for the hidden native title bar on desktop: pressing (or double-clicking)
// it moves/maximizes the window like the system title bar does, so a window can be dragged to
// another display. The system caption buttons stay drawn over its right end (titleBar().right),
// and macOS's traffic lights over its left (titleBar().left).
import { Text, View } from "nsh";
import { titleBar } from "nsh/desktop";
import { t } from "../core/i18n";
import { rootStack } from "../router";
import { DESKTOP_TITLE_BAR_HEIGHT, IconButton } from "./ui";

export function DesktopTitleBar() {
  const canGoBack = () => rootStack.routes().length > 1;
  return (
    <View
      testID="desktop-title-bar"
      desktop={{ windowDrag: true }}
      class="shrink-0 flex-row items-center bg-background"
      style={{
        height: titleBar().height || DESKTOP_TITLE_BAR_HEIGHT,
        paddingLeft: titleBar().left + 16,
        paddingRight: titleBar().right + 16,
      }}
    >
      <If when={canGoBack()}>
        <IconButton icon="back" label={t("common.back")} variant="ghost" size="sm" onPress={() => rootStack.pop()} />
      </If>
      <Text class={`text-[13px] font-semibold text-foreground ${canGoBack() ? "ml-2" : ""}`}>LeTV</Text>
    </View>
  );
}
