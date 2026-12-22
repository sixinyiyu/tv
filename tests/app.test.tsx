import { expect, open, test } from "nsh/test";

test("skeleton app renders the home shell", async () => {
  const app = await open("../App.tsx", { locale: "zh-CN" });
  await app.waitFor("首页");
  expect(app.count("role:tab")).toBe(2);
});
