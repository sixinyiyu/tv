// TVBox config topics: one imported config owns its playback site source ids, lightweight live
// entries and a `hasLive` flag. Live entries are persisted here (not in the global live-source
// store); playlists are fetched lazily only when a topic live entry is opened.
import { persisted } from "../store/persist";

/** One TVBox `lives[]` entry. `id` is stable inside its topic. */
export interface TvBoxLiveEntry {
  id: string;
  name: string;
  url: string;
  kind: number;
  ua?: string;
  epg?: string;
  logo?: string;
  playerType?: string;
}

/** One imported TVBox config (a TVBox topic). */
export interface TvBoxTopicRecord {
  id: string;
  name: string;
  configUrl: string;
  importedAt: number;
  hasLive: boolean;
  sourceIds: string[];
  lives: TvBoxLiveEntry[];
}

export const TVBOX_TOPICS_STORAGE_KEY = "ntv.tvbox-topics.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function parseLive(raw: unknown, index: number): TvBoxLiveEntry | null {
  if (!isRecord(raw)) return null;
  const name = optionalString(raw.name);
  const url = optionalString(raw.url);
  if (!name || !url) return null;
  const kind = typeof raw.kind === "number" && Number.isFinite(raw.kind) ? raw.kind : 0;
  const ua = optionalString(raw.ua);
  const epg = optionalString(raw.epg);
  const logo = optionalString(raw.logo);
  const playerType = optionalString(raw.playerType);
  return {
    id: optionalString(raw.id) ?? `live-${index + 1}`,
    name,
    url,
    kind,
    ...(ua ? { ua } : {}),
    ...(epg ? { epg } : {}),
    ...(logo ? { logo } : {}),
    ...(playerType ? { playerType } : {}),
  };
}

function parseTopics(raw: unknown): TvBoxTopicRecord[] | null {
  if (!Array.isArray(raw)) return null;
  const out: TvBoxTopicRecord[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const id = optionalString(item.id);
    const configUrl = optionalString(item.configUrl);
    if (!id || !configUrl) continue;
    const sourceIds: string[] = [];
    if (Array.isArray(item.sourceIds)) {
      for (const sourceId of item.sourceIds) {
        if (typeof sourceId === "string" && sourceId && !sourceIds.includes(sourceId)) sourceIds.push(sourceId);
      }
    }
    const lives: TvBoxLiveEntry[] = [];
    if (Array.isArray(item.lives)) {
      for (let index = 0; index < item.lives.length; index++) {
        const live = parseLive(item.lives[index], index);
        if (live && !lives.some((existing) => existing.id === live.id)) lives.push(live);
      }
    }
    out.push({
      id,
      name: optionalString(item.name) ?? "TVBox",
      configUrl,
      importedAt:
        typeof item.importedAt === "number" && Number.isFinite(item.importedAt) && item.importedAt >= 0
          ? item.importedAt
          : 0,
      hasLive: lives.length > 0,
      sourceIds,
      lives,
    });
  }
  return out;
}

const store = persisted<TvBoxTopicRecord[]>(TVBOX_TOPICS_STORAGE_KEY, [], parseTopics);

/** All imported TVBox topics (reactive). */
export function tvboxTopics(): TvBoxTopicRecord[] {
  return store.get();
}

/** Finds one imported TVBox topic by id. */
export function findTvBoxTopic(id: string): TvBoxTopicRecord | null {
  return store.get().find((topic) => topic.id === id) ?? null;
}

/** Finds an existing topic imported from the same config URL. */
export function findTvBoxTopicByUrl(configUrl: string): TvBoxTopicRecord | null {
  const target = configUrl.trim();
  return store.get().find((topic) => topic.configUrl === target) ?? null;
}

/** Creates or replaces a TVBox topic. */
export function saveTvBoxTopic(topic: TvBoxTopicRecord): void {
  store.update((list) => {
    const index = list.findIndex((item) => item.id === topic.id);
    if (index < 0) return [...list, topic];
    const next = list.slice();
    next[index] = topic;
    return next;
  });
}

/** Removes a TVBox topic record (its linked playback sources are handled by the caller). */
export function removeTvBoxTopic(id: string): void {
  store.update((list) => list.filter((topic) => topic.id !== id));
}

/** Removes a deleted playback source from every TVBox topic's site references. */
export function detachSourceFromTvBoxTopics(sourceId: string): void {
  store.update((list) =>
    list.map((topic) =>
      topic.sourceIds.includes(sourceId)
        ? { ...topic, sourceIds: topic.sourceIds.filter((id) => id !== sourceId) }
        : topic,
    ),
  );
}
