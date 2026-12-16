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
  await expect(page.locator(".estate-intro")).toHaveCSS("animation-name", "estate-intro-out");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  let resume!: () => void;
  const waitForSubmit = new Promise<void>((resolve) => { resume = resolve; });
  await page.route("**/api/auth/login", async (route) => {
    await waitForSubmit;
    await route.continue();
  });
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText(/Signing you in/).first()).toBeVisible();
  resume();
  await expect(page.getByRole("heading", { name: "Welcome back, Mira" })).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("navigation", { name: "Quick access" }).getByRole("link")).toHaveCount(4);
  await page.getByRole("button", { name: "Close sidebar" }).click();
  await expect(page.getByRole("navigation", { name: "My estate" })).toHaveCount(0);
  await page.getByRole("button", { name: "Open sidebar" }).click();
  await expect(page.getByRole("navigation", { name: "My estate" })).toBeVisible();
  const theme = page.getByRole("button", { name: /Switch color mode/ });
  await theme.click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect(page.locator("aside")).toHaveCSS("transition-duration", "0.25s");
  await theme.click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  const easyMode = page.getByRole("checkbox", { name: "Easy mode" });
  await easyMode.focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("heading", { name: "Set up your vault, one step at a time" })).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByText("Step 2: Choose someone you trust")).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await easyMode.focus();
  await page.keyboard.press("Space");
  await page.getByText("Full setup checklist").click();
  for (const width of [1440, 768, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  const menu = page.getByRole("button", { name: "Open menu" });
  await menu.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await menu.click();
  await page.getByRole("dialog").getByRole("link", { name: "Digital Vault" }).click();
  await expect(page).toHaveURL(/dashboard\/vault$/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator(".estate-intro")).toBeHidden();
});
