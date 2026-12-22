import { createNavStack } from "nsh/base";

export type Route = { name: "main" } | { name: "settings" };

export const rootStack = createNavStack<Route>([{ name: "main" }]);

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
};
