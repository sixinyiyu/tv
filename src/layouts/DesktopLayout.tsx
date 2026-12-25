// Desktop root layout: the window's own title bar is rendered in App.tsx; inside, a persistent sidebar
// (channels, plugins, settings) sits beside the content area.
import { View } from "nsh";
import { SidebarNav } from "../components/SidebarNav";
import { Page } from "../components/ui";
import { RootContent } from "./RootContent";
import { rootPageTitle } from "./TvLayout";

export function DesktopLayout() {
  return (
    <Page title={rootPageTitle()} bar="none">
      <View class="flex-1 flex-row">
        <SidebarNav />
        <RootContent />
      </View>
    </Page>
  );
}
