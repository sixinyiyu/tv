// Loads the current home catalog plugin's declared channels (`Catalog.channels()`) into the shared
// reactive channel signal so the top navigation, sidebar, home chips and settings all follow the plugin
// (reloading when the home source plugin or its settings change).
import { computed, effect, resource, View } from "nsh";
import { uiLanguage } from "../core/i18n";
import { homeCatalog, isTvBoxCatalog, loadCatalogChannels, pluginConfigOf, probeTvBoxLists } from "../core/plugins";
import { probeCatalogPref, setPluginChannels } from "../core/prefs";

export function ChannelsLoader() {
  const source = computed(() => {
    const plugin = homeCatalog(uiLanguage());
    return plugin ? { id: plugin.id, config: JSON.stringify(plugin.config ?? pluginConfigOf(plugin.id)), probe: probeCatalogPref() } : null;
  });

  const channels = resource(source, async (input, info) => {
    if (!input) return [];
    const plugin = homeCatalog(uiLanguage());
    if (!plugin) return [];
    try {
      let channels = await loadCatalogChannels(plugin, info.signal);
      if (input.probe && isTvBoxCatalog(plugin)) {
        const ids = [...new Set(channels.map((channel) => (channel.list == null ? "" : String(channel.list))).filter(Boolean))];
        try {
          const probed = await probeTvBoxLists(plugin, ids);
          if (probed) {
            channels = channels.filter((channel) => channel.list == null || probed.get(String(channel.list)) === true);
          }
        } catch {
          // Keep the declared channels when probing itself is unavailable.
        }
      }
      return channels;
    } catch {
      return [];
    }
  });

  effect(() => {
    if (source() === null) {
      setPluginChannels([]);
      return;
    }
    const value = channels();
    if (value !== undefined) setPluginChannels(value);
  });

  return <View />;
}
