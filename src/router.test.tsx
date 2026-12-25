// Guards that only the topmost root page can mount a native player.
import { expect, test } from "nsh/test";
import { mainRouteIsTop, nav, rootStack, type Route } from "./router";

const main: Route = { name: "main" };
const player: Route = { name: "player" };

test("mainRouteIsTop is true only when the root layout is on top", () => {
  expect(mainRouteIsTop([main])).toBe(true);
  expect(mainRouteIsTop([main, player])).toBe(false);
  expect(mainRouteIsTop([])).toBe(true);
});

test("openPlayer never stacks two player pages", () => {
  const before = rootStack.routes().length;
  nav.openPlayer();
  nav.openPlayer();
  expect(rootStack.routes().length).toBe(before + 1);
  expect(rootStack.routes()[rootStack.routes().length - 1]?.name).toBe("player");
  rootStack.pop();
});
