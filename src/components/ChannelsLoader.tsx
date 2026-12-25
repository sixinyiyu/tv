// Loads the current home catalog plugin's declared channels (`Catalog.channels()`) into the shared
// reactive channel signal so the top navigation, sidebar, home chips and settings all follow the plugin
// (reloading when the home source plugin or its settings change).
import { computed, effect, resource, View } from "nsh";
import { uiLanguage } from "../core/i18n";
import { homeCatalog, loadCatalogChannels, pluginConfigOf } from "../core/plugins";
import { setPluginChannels } from "../core/prefs";

export function ChannelsLoader() {
  const source = computed(() => {
    const plugin = homeCatalog(uiLanguage());
    return plugin ? { id: plugin.id, config: JSON.stringify(plugin.config ?? pluginConfigOf(plugin.id)) } : null;
  });

  const channels = resource(source, async (input, info) => {
    if (!input) return [];
    const plugin = homeCatalog(uiLanguage());
    if (!plugin) return [];
    try {
      return await loadCatalogChannels(plugin, info.signal);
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
