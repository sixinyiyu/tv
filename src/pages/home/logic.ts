export interface HomeSection {
  id: string;
  title: string;
  layout: "hero" | "posters" | "backdrops" | "tiles" | "people" | "images" | "facts" | "text";
}

export const HOME_SECTIONS: readonly HomeSection[] = [
  { id: "hero", title: "精选", layout: "hero" },
  { id: "popular", title: "热门", layout: "posters" },
];
