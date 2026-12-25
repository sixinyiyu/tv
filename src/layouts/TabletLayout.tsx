// Tablet root layout: compact top channel navigation above the content area (TopNav adapts its density).
import { View } from "nsh";
import { TopNav } from "../components/RootNav";
import { Page } from "../components/ui";
import { RootContent } from "./RootContent";
import { rootPageTitle } from "./TvLayout";

export function TabletLayout() {
  return (
    <Page title={rootPageTitle()} bar="none">
      <View class="flex-1 flex-col">
        <TopNav />
        <RootContent />
      </View>
    </Page>
  );
}
