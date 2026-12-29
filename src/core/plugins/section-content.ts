// Shared rule for whether a home/catalog section carries anything to draw.
import type { Section } from "ntv-native";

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

/**
 * Whether a section with a `list` should show the header's "See all" link. Only rows that reveal
 * a partial preview in one line (grid columns / horizontal rows) benefit from the link; a `list`
 * layout already draws every inline item as a vertical list, so "See all" would be redundant.
 */
export function sectionShowsSeeAll(section: Section): boolean {
  if (!section.list) return false;
  const count = section.media.length;
  switch (section.layout) {
    case "list":
      return false;
    case "row1":
      return count === 0 || count > 1;
    case "row2":
      return count === 0 || count > 2;
    case "row3":
      return count === 0 || count > 3;
    case "row4":
      return count === 0 || count > 4;
    case "posters":
    case "backdrops":
      return count !== 1;
    default:
      return true;
  }
}
