// Recent catalog search keywords, persisted in `ntv.search-history.v1`.
import { persisted } from "../store/persist";

export const SEARCH_HISTORY_STORAGE_KEY = "ntv.search-history.v1";
const MAX_TERMS = 12;

function parseTerms(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const text = item.trim();
      if (text && !out.includes(text)) out.push(text);
    }
  }
  return out.slice(0, MAX_TERMS);
}

const store = persisted<string[]>(SEARCH_HISTORY_STORAGE_KEY, [], parseTerms);

/** Recent search keywords, most recent first (reactive). */
export function recentSearches(): string[] {
  return store.get();
}

/** Remembers a search keyword. */
export function addSearchHistory(keyword: string): void {
  const text = keyword.trim();
  if (!text) return;
  store.update((list) => [text, ...list.filter((item) => item !== text)].slice(0, MAX_TERMS));
}

/** Clears recent searches. */
export function clearSearchHistory(): void {
  if (store.get().length > 0) store.set([]);
}
