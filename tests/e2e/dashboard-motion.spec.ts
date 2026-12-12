import { expect, test } from "@playwright/test";

test("sign-in feedback, dashboard shortcuts and mobile navigation", async ({ page }) => {
  test.setTimeout(60000);
  const email = `motion.${Date.now()}@test.digitalestate.local`;
  const password = "EstateTests2026";
  const registration = await page.request.post("/api/auth/register", {
    data: { fullName: "Mira Roy", email, password },
  });
  expect(registration.ok()).toBeTruthy();
  await page.context().clearCookies();
  await page.goto("/login");
  await expect(page.locator(".estate-intro")).toHaveCount(0);
  await expect(page.locator(".estate-route-progress")).toHaveCount(1);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  let resume!: () => void;
  const waitForSubmit = new Promise<void>((resolve) => { resume = resolve; });
  await page.route("**/api/auth/login", async (route) => {
    await waitForSubmit;
    await route.continue();
  });
  await page.getByRole("button", { name: "Sign In", exact: true }).press("Enter");
  await expect(page.getByText("Signing you in", { exact: true })).toBeVisible();
  resume();
  await expect(page.getByRole("heading", { name: "Welcome back, Mira" })).toBeVisible({ timeout: 20000 });
  await page.getByRole("button", { name: "I’m OK, check in", exact: true }).press("Enter");
  await expect(page.getByText("Safety check-in confirmed", { exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Quick access" }).getByRole("link")).toHaveCount(4);
  await page.getByRole("button", { name: "Close sidebar" }).click();
  await expect(page.getByRole("navigation", { name: "My estate" })).toHaveCount(0);
  await page.getByRole("button", { name: "Open sidebar" }).click();
  await expect(page.getByRole("navigation", { name: "My estate" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch to dark mode" })).toBeVisible();
  const palette = page.getByRole("button", { name: "Open command palette" });
  await palette.focus();
  await palette.press("Control+k");
  const commandSearch = page.getByRole("combobox", { name: "Search pages and actions" });
  await expect(commandSearch).toBeFocused();
  await commandSearch.fill("trust graph");
  await expect(page.getByRole("option", { name: "Trust Graph" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(palette).toBeFocused();
  const notifications = page.getByRole("button", { name: /^Notifications/ });
  await notifications.click();
  await expect(page.getByRole("link", { name: "View all notifications" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(notifications).toBeFocused();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expect(page.locator("aside")).toHaveCSS("transition-duration", "0.2s");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await page.getByText("Full setup checklist").click();
  for (const width of [1440, 768, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  const menu = page.getByRole("button", { name: "Toggle navigation menu" });
  await menu.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await menu.click();
  await page.getByRole("dialog").getByRole("link", { name: "Digital Vault" }).click();
  await expect(page).toHaveURL(/dashboard\/vault$/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator(".estate-intro")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const vaultResponse = await page.request.get("/dashboard/vault");
  expect(await vaultResponse.text()).toMatch(/<html[^>]*data-theme="dark"/);
});
