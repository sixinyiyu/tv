// Pure helpers for the home page: row keys and deciding whether a plugin's section has anything to draw.
import type { Section } from "ntv-native";

/** A stable row key for a section (plugins may repeat titles across layouts). */
export function sectionKey(section: Section): string {
  return `${section.layout}:${section.id}`;
}

/** Whether `section` carries content for its layout; an empty row is skipped rather than leaving a bare title. */
export function sectionHasContent(section: Section): boolean {
  switch (section.layout) {
    case "hero":
    case "posters":
    case "backdrops":
    case "row1":
    case "row2":
    case "row3":
    case "row4":
    case "list":
      // A row may carry only a `list` id; HomePage lazy-loads its first page with Catalog.list().
      return section.media.length > 0 || !!section.list;
    case "live":
      return section.live.length > 0;
    case "tiles":
      return section.tiles.length > 0;
    case "people":
      return section.people.length > 0;
    case "images":
      return section.images.length > 0;
    case "facts":
      return section.facts.length > 0;
    case "text":
      return !!section.text && section.text.trim().length > 0;
    default:
      return false;
  }
}

/** The sections worth rendering, in the plugin's order. */
export function visibleSections(sections: readonly Section[]): Section[] {
  return sections.filter(sectionHasContent);
}
