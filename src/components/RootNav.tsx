// Shared top navigation for TV and tablet: LeTV brand, 首页, 直播, the enabled content channels, 我的, and quick
// entries to plugins/settings. Every item is a Pressable (a focusable button), so the TV remote can drive it.
import { Text, View } from "nsh";
import { t } from "../core/i18n";
import { activeChannel, enabledChannels, rootTab, selectChannel, selectRootTab } from "../core/prefs";
import { Icon, IconButton, isTv, Pressable } from "./ui";

function NavItem(props: { label: string; active: boolean; onPress: () => void }) {
  const tv = isTv();
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityLabel={props.label}
      class={`rounded-full ${props.active ? "bg-primary/15" : ""} ${tv ? "px-5 py-2" : "px-3 py-1.5"}`}
    >
      <View class="items-center gap-1">
        <Text
          class={`${tv ? "text-[25px]" : "text-[18px]"} ${props.active ? "font-bold text-foreground" : "font-medium text-muted-foreground"} line-clamp-1`}
        >
          {props.label}
        </Text>
        <View
          class={`w-6 h-1 rounded-full ${tv ? "mt-1" : "mt-0.5"}`}
          classList={{ "bg-primary": props.active, "bg-transparent": !props.active }}
        />
      </View>
    </Pressable>
  );
}

export function TopNav() {
  const tv = isTv();
  return (
    <View class={`shrink-0 flex-row items-center ${tv ? "h-[104px] px-16 gap-6" : "h-[72px] px-10 gap-4"}`}>
      <Pressable onPress={() => selectChannel("home")} accessibilityLabel="LeTV" class="shrink-0 flex-row items-center gap-3 rounded-xl">
        <View class={`${tv ? "size-9" : "size-8"} items-center justify-center rounded-xl bg-primary`}>
          <Icon name="play" tone="on-primary" />
        </View>
        <Text class={`${tv ? "text-[31px]" : "text-[22px]"} font-bold text-foreground`}>LeTV</Text>
      </Pressable>
      <View class="min-w-0 flex-1 flex-row items-center gap-1">
        <NavItem
          label={t("main.home")}
          active={rootTab() === "home" && activeChannel() === "home"}
          onPress={() => selectChannel("home")}
        />
        <NavItem
          label={t("live.title")}
          active={rootTab() === "live"}
          onPress={() => selectRootTab("live")}
        />
        <NavItem
          label={t("music.title")}
          active={rootTab() === "music"}
          onPress={() => selectRootTab("music")}
        />
        <Each of={enabledChannels()} key={(channel) => channel.id}>
          {(channel) => (
            <NavItem
              label={channel().title}
              active={rootTab() === "home" && activeChannel() === channel().id}
              onPress={() => selectChannel(channel().id)}
            />
          )}
        </Each>
        <NavItem
          label={t("main.mine")}
          active={rootTab() === "plugins" || rootTab() === "settings"}
          onPress={() => selectRootTab("settings")}
        />
      </View>
      <View class="shrink-0 flex-row items-center gap-2">
        <IconButton icon="search" label={t("search.title")} variant="ghost" onPress={() => selectRootTab("search")} />
        <IconButton icon="heart" label={t("favorites.title")} variant="ghost" onPress={() => selectRootTab("favorites")} />
        <IconButton icon="history" label={t("history.title")} variant="ghost" onPress={() => selectRootTab("history")} />
        <IconButton icon="grid" label={t("plugins.title")} variant="ghost" onPress={() => selectRootTab("plugins")} />
        <IconButton icon="gear" label={t("settings.title")} variant="ghost" onPress={() => selectRootTab("settings")} />
      </View>
    </View>
  );
}
