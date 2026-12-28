// Pure helpers for the home page: row keys and deciding whether a plugin's section has anything to draw.
import type { Section } from "ntv-native";
import { sectionHasContent } from "../../core/plugins/section-content";

export { sectionHasContent };

/** A stable row key for a section (plugins may repeat titles across layouts). */
export function sectionKey(section: Section): string {
  return `${section.layout}:${section.id}`;
}

/** The sections worth rendering, in the plugin's order. */
export function visibleSections(sections: readonly Section[]): Section[] {
  return sections.filter(sectionHasContent);
}
