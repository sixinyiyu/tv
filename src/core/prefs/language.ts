// Device-local language preference (`""` follows the system). Applied to nsh's i18n at start-up so
// the interface and the plugin manifests (which take the current language) switch together.
import { persisted } from "../store/persist";

export type LanguagePref = "" | "zh" | "en";

export const LANGUAGE_STORAGE_KEY = "ntv.language.v1";

function parseLanguage(raw: unknown): LanguagePref | null {
  return raw === "" || raw === "zh" || raw === "en" ? raw : null;
}

const store = persisted<LanguagePref>(LANGUAGE_STORAGE_KEY, "", parseLanguage);

/** The saved language preference (reactive). */
export function languagePref(): LanguagePref {
  return store.get();
}

/** Persists a language preference. */
export function setLanguagePref(next: LanguagePref): void {
  if (store.get() !== next) store.set(next);
}

/** The BCP 47 tag handed to nsh's `setLocale`, or null to follow the system. */
export function languageLocale(pref: LanguagePref = store.get()): string | null {
  if (pref === "zh") return "zh-CN";
  if (pref === "en") return "en-US";
  return null;
}
