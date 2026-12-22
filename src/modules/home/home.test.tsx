import { expect, test } from "nsh/test";
import { HOME_SECTIONS } from "./logic";

test("home skeleton exposes the initial sections", () => {
  expect(HOME_SECTIONS.length).toBeGreaterThan(0);
  expect(HOME_SECTIONS[0].layout).toBe("hero");
});
