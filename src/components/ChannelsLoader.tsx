// Loads the current home catalog plugin's declared channels (`Catalog.channels()`) into the shared
// reactive channel signal so the top navigation, sidebar, home chips and settings all follow the plugin
// (reloading when the home source plugin or its settings change).
import { computed, effect, resource, View } from "nsh";
import { uiLanguage } from "../core/i18n";
import { homeCatalog, loadCatalogChannels, pluginConfigOf, probeCatalogChannels } from "../core/plugins";
import {
  activeChannel,
  curatedScheduleTick,
  probeCatalogPref,
  refreshCuratedSchedule,
  resetActiveChannel,
  setPluginChannels,
} from "../core/prefs";

export function ChannelsLoader() {
  // Curated channels can have time-based visibility (`schedule` in Le优选 JSON); re-read them
  // periodically so a channel appears/disappears at its window boundary without an app restart.
  effect(() => {
    const plugin = homeCatalog(uiLanguage());
    if (!plugin || plugin.id !== "curated") return;
    const timer = setInterval(() => refreshCuratedSchedule(), 60_000);
    return () => clearInterval(timer);
  });

  const source = computed(() => {
    const plugin = homeCatalog(uiLanguage());
    if (!plugin) return null;
    return {
      id: plugin.id,
      config: JSON.stringify(plugin.config ?? pluginConfigOf(plugin.id)),
      probe: probeCatalogPref(),
      refresh: plugin.id === "curated" ? curatedScheduleTick() : 0,
    };
  });

  const channels = resource(source, async (input, info) => {
    if (!input) return [];
    const plugin = homeCatalog(uiLanguage());
    if (!plugin) return [];
    try {
      const channels = await loadCatalogChannels(plugin, info.signal);
      if (!input.probe) return channels;
      try {
        return await probeCatalogChannels(plugin, channels, info.signal);
      } catch {
        // Keep the declared channels when probing itself is unavailable.
        return channels;
      }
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
    if (value !== undefined) {
      setPluginChannels(value);
      const current = activeChannel();
      if (current !== "home" && !value.some((channel) => channel.id === current)) resetActiveChannel();
    }
  });

  return <View />;
}
