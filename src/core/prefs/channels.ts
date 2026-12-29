// Content channels are declared by the current catalog plugin (`Catalog.channels()`); the host only keeps
// per-device enable/disable overrides (`ntv.channels.v1`). No channel list or list ids live in the app.
import { signal } from "nsh";
import type { Channel } from "ntv-native";
import { persisted } from "../store/persist";

export type ChannelDef = Channel;

export const CHANNELS_STORAGE_KEY = "ntv.channels.v1";

function parseDisabled(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value === "string" && value && !out.includes(value)) out.push(value);
  }
  return out;
}

const disabledStore = persisted<string[]>(CHANNELS_STORAGE_KEY, [], parseDisabled);
const channelsSignal = signal<Channel[]>([]);
const curatedSchedule = signal(0);

/** Monotonic tick used to re-check Le优选 `schedule` windows without restarting the app. */
export function curatedScheduleTick(): number {
  return curatedSchedule();
}

/** Triggers a periodic schedule re-check (called by the channel loader's timer). */
export function refreshCuratedSchedule(): void {
  curatedSchedule.update((value) => value + 1);
}

/** Channels declared by the current home catalog plugin, in the plugin's order (reactive). */
export function pluginChannels(): Channel[] {
  return channelsSignal();
}

/** Replaces the plugin-declared channels (called by ChannelsLoader after Catalog.channels()). */
export function setPluginChannels(next: Channel[]): void {
  channelsSignal.set(next);
}

/** Whether the user disabled `id` in the top navigation. */
export function isChannelDisabled(id: string): boolean {
  return disabledStore.get().includes(id);
}

/** Enables or disables a plugin-declared channel locally. */
export function setChannelDisabled(id: string, disabled: boolean): void {
  disabledStore.update((current) => {
    const present = current.includes(id);
    if (present === disabled) return current;
    return disabled ? [...current, id] : current.filter((item) => item !== id);
  });
}

/** All plugin-declared channels (for the settings page). */
export function allChannels(): Channel[] {
  return channelsSignal();
}

/** The enabled channels shown in the top navigation. */
export function enabledChannels(): Channel[] {
  return channelsSignal().filter((channel) => !isChannelDisabled(channel.id));
}

/** Looks up a plugin-declared channel by id. */
export function channelDef(id: string): Channel | undefined {
  return channelsSignal().find((channel) => channel.id === id);
}
