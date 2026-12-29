import { createNavStack } from "nsh/base";
import type { MatchHints } from "./core/sources/match";

/** A catalog plugin's list page (all items of a home row or category tile). */
export type CatalogListRoute = {
  name: "catalog-list";
  pluginId: string;
  listId: string;
  title: string;
};

/** A declarative catalog page (Catalog.page: channel / topic / campaign). */
export type CatalogPageRoute = {
  name: "catalog-page";
  pluginId: string;
  pageId: string;
  title: string;
};

/** A media detail page (Catalog.detail). */
export type DetailRoute = {
  name: "detail";
  pluginId: string;
  mediaId: string;
  title: string;
};

/** A media's episode picker (playback sources + episodes). */
export type EpisodesRoute = {
  name: "episodes";
  pluginId: string;
  mediaId: string;
  title: string;
  hints?: MatchHints;
};

/** An imported TVBox config's topic page (sites + optional live entries). */
export type TvBoxTopicRoute = {
  name: "tvbox-topic";
  topicId: string;
};

/** A live menu scoped to one TVBox topic live entry (never mixes global live sources). */
export type TvBoxLiveRoute = {
  name: "tvbox-live";
  topicId: string;
  liveId: string;
};

export type Route =
  | { name: "main" }
  | CatalogListRoute
  | CatalogPageRoute
  | DetailRoute
  | EpisodesRoute
  | TvBoxTopicRoute
  | TvBoxLiveRoute
  | { name: "player" }
  | { name: "music-player" }
  | { name: "playlist" };

export const rootStack = createNavStack<Route>([{ name: "main" }]);

/** Whether the root layout (home/live/etc.) is the top page, so pushed player pages do not coexist with it. */
export function mainRouteIsTop(routes: readonly Route[]): boolean {
  return routes.length <= 1 || routes[routes.length - 1]?.name === "main";
}

export const nav = {
  push(route: Route) {
    rootStack.push(route);
  },
  pop() {
    rootStack.pop();
  },
  replace(route: Route) {
    rootStack.replace(route);
  },
  openCatalogList(pluginId: string, listId: string, title: string) {
    rootStack.push({ name: "catalog-list", pluginId, listId, title });
  },
  openCatalogPage(pluginId: string, pageId: string, title: string) {
    rootStack.push({ name: "catalog-page", pluginId, pageId, title });
  },
  openDetail(pluginId: string, mediaId: string, title: string) {
    rootStack.push({ name: "detail", pluginId, mediaId, title });
  },
  openEpisodes(pluginId: string, mediaId: string, title: string, hints?: MatchHints) {
    rootStack.push({ name: "episodes", pluginId, mediaId, title, hints });
  },
  openTvBoxTopic(topicId: string) {
    rootStack.push({ name: "tvbox-topic", topicId });
  },
  openTvBoxLive(topicId: string, liveId: string) {
    rootStack.push({ name: "tvbox-live", topicId, liveId });
  },
  openPlayer() {
    const routes = rootStack.routes();
    if (routes[routes.length - 1]?.name === "player") return;
    rootStack.push({ name: "player" });
  },
  openPlaylist() {
    rootStack.push({ name: "playlist" });
  },
  openMusicPlayer() {
    const routes = rootStack.routes();
    if (routes[routes.length - 1]?.name === "music-player") return;
    rootStack.push({ name: "music-player" });
  },
};
