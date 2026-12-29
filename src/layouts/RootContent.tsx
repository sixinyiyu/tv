// The page area of every root layout: live / plugins / settings tabs, or (on the home tab) the dynamic home page
// and the selected content channel.
import { View } from "nsh";
import { activeChannel, rootTab, type ChannelId } from "../core/prefs";
import { ChannelPage } from "../pages/channel/ChannelPage";
import { HistoryPage } from "../pages/history/HistoryPage";
import { FavoritesPage } from "../pages/favorites/FavoritesPage";
import { HomePage } from "../pages/home/HomePage";
import { LivePage } from "../pages/live/LivePage";
import { MusicPage } from "../pages/music/MusicPage";
import { PluginsPage } from "../pages/plugins/PluginsPage";
import { SearchPage } from "../pages/search/SearchPage";
import { SettingsPage } from "../pages/settings/SettingsPage";

export function RootContent() {
  return (
    <View class="min-h-0 flex-1">
      <If
        when={rootTab() === "live"}
        else={
          <If
            when={rootTab() === "plugins"}
            else={
              <If
                when={rootTab() === "settings"}
                else={
                  <If
                    when={rootTab() === "search"}
                    else={
                      <If
                        when={rootTab() === "history"}
                        else={
                          <If
                            when={rootTab() === "favorites"}
                            else={
                              <If
                                when={rootTab() === "music"}
                                else={
                                  <If
                                    when={activeChannel() === "home"}
                                    else={<ChannelPage channel={activeChannel() as ChannelId} />}
                                  >
                                    <HomePage />
                                  </If>
                                }
                              >
                                <MusicPage />
                              </If>
                            }
                          >
                            <FavoritesPage />
                          </If>
                        }
                      >
                        <HistoryPage />
                      </If>
                    }
                  >
                    <SearchPage />
                  </If>
                }
              >
                <SettingsPage />
              </If>
            }
          >
            <PluginsPage />
          </If>
        }
      >
        <LivePage />
      </If>
    </View>
  );
}
