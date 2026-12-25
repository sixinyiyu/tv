// The app-owned title bar for the hidden native title bar on desktop: pressing (or double-clicking)
// it moves/maximizes the window like the system title bar does, so a window can be dragged to
// another display. The system caption buttons stay drawn over its right end (titleBar().right),
// and macOS's traffic lights over its left (titleBar().left).
import { Text, View } from "nsh";
import { titleBar } from "nsh/desktop";
import { DESKTOP_TITLE_BAR_HEIGHT } from "./ui";

export function DesktopTitleBar() {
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
      <Text class="text-[13px] font-semibold text-foreground">LeTV</Text>
    </View>
  );
}
