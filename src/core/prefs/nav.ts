// The root navigation shared by every layout: bottom tabs (phone), top channels (TV/tablet/desktop),
// and the active content channel while `rootTab` is "home". Not persisted: the app opens on home.
import { signal } from "nsh";

/** The root sections of the phone's bottom tab bar. */
export type RootTab = "home" | "live" | "music" | "plugins" | "settings" | "search" | "history" | "favorites";

/** A content channel id declared by the current catalog plugin (besides 首页). */
export type ChannelId = string;

/** What the home tab currently shows: the dynamic home page or one content channel. */
export type HomeView = "home" | ChannelId;

export type SettingsSection = "general" | "channels" | "sources" | "live" | "music" | "about";

const tab = signal<RootTab>("home");
const channel = signal<HomeView>("home");
const settingsRequest = signal<{ section: SettingsSection; seq: number }>({ section: "general", seq: 0 });

/** The active root tab (reactive). */
export const rootTab = (): RootTab => tab();

/** The active home view: "home" or a content channel (reactive). */
export const activeChannel = (): HomeView => channel();

/** Switches the root tab; any tab change returns the home tab to the dynamic home page. */
export function selectRootTab(next: RootTab): void {
  if (channel() !== "home") channel.set("home");
  if (tab() !== next) tab.set(next);
}

/** Which section the settings page should show (e.g. "sources" when sent from the episodes page). */
export const settingsSection = (): SettingsSection => settingsRequest().section;

/** Opens settings at `section` (switching the root tab to settings). */
export function openSettingsSection(section: SettingsSection): void {
  settingsRequest.update((current) => ({ section, seq: current.seq + 1 }));
  selectRootTab("settings");
}

/** Opens a top-navigation channel (keeps the root tab on "home"). */
export function selectChannel(next: HomeView): void {
  if (tab() !== "home") tab.set("home");
  if (channel() !== next) channel.set(next);
}

/** Returns the home content channel to the dynamic home page without switching the root tab. */
export function resetActiveChannel(): void {
  if (channel() !== "home") channel.set("home");
}
