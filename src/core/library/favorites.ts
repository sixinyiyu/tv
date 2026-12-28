// Local favorites (片单): media the user added from the detail page, persisted in `ntv.favorites.v1`.
import type { Media } from "ntv-native";
import { persisted } from "../store/persist";

export interface FavoriteRecord {
  media: Media;
  addedAt: number;
  /** Catalog plugin that produced `media`, so the favorite can reopen its detail page. */
  pluginId?: string | null;
}

export const FAVORITES_STORAGE_KEY = "ntv.favorites.v1";

function parseFavorites(raw: unknown): FavoriteRecord[] | null {
  if (!Array.isArray(raw)) return null;
  const out: FavoriteRecord[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const r = item as Record<string, unknown>;
    const media = r.media as Media | undefined;
    if (!media || typeof media.id !== "string" || typeof media.title !== "string") continue;
    out.push({
      media,
      addedAt: typeof r.addedAt === "number" && Number.isFinite(r.addedAt) ? r.addedAt : 0,
      pluginId: typeof r.pluginId === "string" && r.pluginId ? r.pluginId : null,
    });
  }
  return out;
}

const store = persisted<FavoriteRecord[]>(FAVORITES_STORAGE_KEY, [], parseFavorites);

/** Favorites, most recent first (reactive). */
export function favoriteItems(): FavoriteRecord[] {
  return store.get();
}

/** Whether `mediaId` is in favorites. */
export function isFavorite(mediaId: string): boolean {
  return store.get().some((item) => item.media.id === mediaId);
}

/** Adds or removes `media` from favorites; returns whether it is now a favorite. */
export function toggleFavorite(media: Media, pluginId?: string | null): boolean {
  const exists = isFavorite(media.id);
  if (exists) {
    store.update((list) => list.filter((item) => item.media.id !== media.id));
    return false;
  }
  store.update((list) => [{ media, addedAt: Date.now(), pluginId: pluginId ?? null }, ...list]);
  return true;
}

/** Removes one favorite by media id. */
export function removeFavorite(mediaId: string): void {
  store.update((list) => list.filter((item) => item.media.id !== mediaId));
}

/** Clears the whole favorite list. */
export function clearFavorites(): void {
  store.update((list) => (list.length === 0 ? list : []));
}
