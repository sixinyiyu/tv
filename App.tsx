import { effect, mount, View } from "nsh";
import { NavStack } from "nsh/base";
import { Window } from "nsh/desktop";
import { setLocale } from "nsh/i18n";
import { ChannelsLoader } from "./src/components/ChannelsLoader";
import { DesktopTitleBar } from "./src/components";
import { DESKTOP_TITLE_BAR_HEIGHT, formFactor, FORM, LaunchCover } from "./src/components/ui";
import { languageLocale, languagePref } from "./src/core/prefs";
import { DesktopLayout, PhoneLayout, TabletLayout, TvLayout } from "./src/layouts";
import { CatalogListPage } from "./src/pages/catalog/CatalogListPage";
import { CatalogPageRoute } from "./src/pages/catalog/CatalogPageRoute";
import { MediaDetailPage } from "./src/pages/detail/MediaDetailPage";
import { EpisodesPage } from "./src/pages/episodes/EpisodesPage";
import { LivePage } from "./src/pages/live/LivePage";
import { PlayerPage } from "./src/pages/player/PlayerPage";
import { MusicPlayerPage } from "./src/pages/music/MusicPlayerPage";
import { PlaylistPage } from "./src/pages/playlist/PlaylistPage";
import { TvBoxTopicPage } from "./src/pages/tvbox/TvBoxTopicPage";
import { rootStack } from "./src/router";

function RootLayout() {
  return (
    <If
      when={formFactor() === "tv"}
      else={
        <If
          when={formFactor() === "tablet"}
          else={
            <If when={formFactor() === "desktop"} else={<PhoneLayout />}>
              <DesktopLayout />
            </If>
          }
        >
          <TabletLayout />
        </If>
      }
    >
      <TvLayout />
    </If>
  );
}

function App() {
  // Apply the device-local language preference ("" follows the system) to nsh's i18n.
  effect(() => {
    setLocale(languageLocale(languagePref()));
  });

  return (
    <View class="flex-1 bg-background">
      <ChannelsLoader />
      <If when={FORM === "desktop"}>
        <DesktopTitleBar />
      </If>
      <NavStack state={rootStack} class="flex-1">
        {(route) => {
          switch (route.name) {
            case "catalog-list":
              return <CatalogListPage route={route} />;
            case "catalog-page":
              return <CatalogPageRoute route={route} />;
            case "detail":
              return <MediaDetailPage route={route} />;
            case "episodes":
              return <EpisodesPage route={route} />;
            case "tvbox-topic":
              return <TvBoxTopicPage route={route} />;
            case "tvbox-live":
              return <LivePage route={route} />;
            case "player":
              return <PlayerPage />;
            case "music-player":
              return <MusicPlayerPage />;
            case "playlist":
              return <PlaylistPage />;
            default:
              return <RootLayout />;
          }
        }}
      </NavStack>
      <LaunchCover />
    </View>
  );
}

function AppWindow() {
  return (
    <Window
      id="main"
      title="LeTV"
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
