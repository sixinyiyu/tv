// Whether to probe catalog channels and home rows for every home source before showing them, so
// empty or failing categories are hidden instead of leading to "load failed" pages.
import { persisted } from "../store/persist";

export const CATALOG_PROBE_STORAGE_KEY = "ntv.catalog-probe.v1";

function parseBool(raw: unknown): boolean | null {
  return typeof raw === "boolean" ? raw : null;
}

const store = persisted<boolean>(CATALOG_PROBE_STORAGE_KEY, true, parseBool);

export function probeCatalogPref(): boolean {
  return store.get();
}

export function setProbeCatalogPref(value: boolean): void {
  if (store.get() !== value) store.set(value);
}
