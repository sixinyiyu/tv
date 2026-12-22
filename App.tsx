import { mount, View } from "nsh";
import { NavStack } from "nsh/base";
import { Window } from "nsh/desktop";
import { rootStack } from "./src/app/router";
import { PhoneShell } from "./src/app/shells";
import { DESKTOP_TITLE_BAR_HEIGHT, FORM, LaunchCover } from "./src/design";

function App() {
  return (
    <View class="flex-1 bg-background">
      <NavStack state={rootStack} class="flex-1">
        {() => <PhoneShell />}
      </NavStack>
      <LaunchCover />
    </View>
  );
}

function AppWindow() {
  return (
    <Window
      id="main"
      title="NTV"
      defaultSize={{ width: 1280, height: 800 }}
      minSize={{ width: 920, height: 600 }}
      defaultPosition="center"
      restoreBounds
      titleBar={FORM === "desktop" ? { style: "hidden", height: DESKTOP_TITLE_BAR_HEIGHT } : undefined}
    >
      <App />
    </Window>
  );
}

mount(AppWindow);
