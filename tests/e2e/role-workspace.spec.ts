import { expect, test, type Page } from "@playwright/test";

async function demo(page: Page, accountKey?: string) {
  const data = accountKey ? { action: "switch_user", accountKey } : { action: "reset" };
  expect((await page.request.post("/api/demo", { data })).ok()).toBeTruthy();
}

test("role workspaces fit small screens and wide desktops", async ({ page, context, baseURL }, info) => {
  test.setTimeout(90000);
  await demo(page);
  for (const [role, route] of [
    ["owner", "invitations/accept"], ["owner", "delegated/tasks"],
    ["beneficiary1", "beneficiary"], ["verifier1", "verifier"], ["admin", "admin"],
  ]) {
    await demo(page, role);
    for (const width of [1440, 360]) {
      await context.addCookies([{ name: "de-theme", value: width === 360 ? "light" : "dark", url: baseURL! }]);
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/" + route);
      await expect(page.locator("main h1")).toBeVisible();
      await expect(page).toHaveURL(new RegExp("/" + route + "$"));
      if (route === "delegated/tasks") await expect(page.getByText("No active delegation is assigned to this account.")).toBeVisible();
      if (role === "admin") await expect(page.getByRole("heading", { name: "Account management" })).toBeVisible();
      if (role === "verifier1") await expect(page.getByText("No requests waiting for your vote")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), route + width).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(route.replace("/", "-") + "-" + width + ".png"), animations: "disabled" });
    }
  }
});

test("beneficiary request steps follow keyboard focus and reduced motion", async ({ page }) => {
  await demo(page);
  await demo(page, "beneficiary1");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/beneficiary");
  await page.getByRole("tab", { name: "Request access" }).press("Enter");
  await page.getByRole("button", { name: "Continue", exact: true }).press("Enter");
  const step = page.getByText("Tell us what happened");
  await expect(step).toBeFocused();
  expect(await step.evaluate(el => getComputedStyle(el.parentElement!).animationName)).toBe("none");
  await page.getByRole("button", { name: "Back", exact: true }).press("Enter");
  await expect(page.locator("legend").filter({ hasText: "Choose assets" })).toBeFocused();
});
