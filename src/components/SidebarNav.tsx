// Desktop sidebar: LeTV brand, 首页 + 直播 + enabled content channels + 我的, and plugins/settings at the bottom.
import { Text, View } from "nsh";
import { t } from "../core/i18n";
import { activeChannel, enabledChannels, rootTab, selectChannel, selectRootTab } from "../core/prefs";
import { Icon, Pressable } from "./ui";

function SideItem(props: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityLabel={props.label}
      class={`rounded-xl px-3 py-2 ${props.active ? "bg-primary/15" : ""}`}
    >
      <Text class={`text-[15px] ${props.active ? "font-bold text-foreground" : "font-medium text-muted-foreground"} line-clamp-1`}>
        {props.label}
      </Text>
    </Pressable>
  );
}

export function SidebarNav() {
  return (
    <View class="w-[200px] shrink-0 flex-col gap-1 px-3 py-5 border-r border-border">
      <Pressable onPress={() => selectChannel("home")} accessibilityLabel="LeTV" class="flex-row items-center gap-2.5 rounded-xl px-2 py-2">
        <View class="size-8 items-center justify-center rounded-xl bg-primary">
          <Icon name="play" tone="on-primary" />
        </View>
        <Text class="text-[22px] font-bold text-foreground">LeTV</Text>
      </Pressable>
      <View class="h-3" />
      <SideItem
        label={t("main.home")}
        active={rootTab() === "home" && activeChannel() === "home"}
        onPress={() => selectChannel("home")}
      />
      <SideItem
        label={t("live.title")}
        active={rootTab() === "live"}
        onPress={() => selectRootTab("live")}
      />
      <SideItem
        label={t("music.title")}
        active={rootTab() === "music"}
        onPress={() => selectRootTab("music")}
      />
      <Each of={enabledChannels()} key={(channel) => channel.id}>
        {(channel) => (
          <SideItem
            label={channel().title}
            active={rootTab() === "home" && activeChannel() === channel().id}
            onPress={() => selectChannel(channel().id)}
          />
        )}
      </Each>
      <SideItem
        label={t("main.mine")}
        active={rootTab() === "settings"}
        onPress={() => selectRootTab("settings")}
      />
      <SideItem
        label={t("search.title")}
        active={rootTab() === "search"}
        onPress={() => selectRootTab("search")}
      />
      <SideItem
        label={t("favorites.title")}
        active={rootTab() === "favorites"}
        onPress={() => selectRootTab("favorites")}
      />
      <SideItem
        label={t("history.title")}
        active={rootTab() === "history"}
        onPress={() => selectRootTab("history")}
      />
      <View class="flex-1" />
      <SideItem
        label={t("plugins.title")}
        active={rootTab() === "plugins"}
        onPress={() => selectRootTab("plugins")}
      />
      <SideItem
        label={t("settings.title")}
        active={rootTab() === "settings"}
        onPress={() => selectRootTab("settings")}
      />
    </View>
  );
}
