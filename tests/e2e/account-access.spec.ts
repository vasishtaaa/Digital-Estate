import { expect, test } from "@playwright/test";

test("account pages fill the desktop and keep fields within reach on phones", async ({ page }) => {
  for (const path of ["/login", "/register"]) {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const art = page.locator("main aside");
    const panel = await art.boundingBox();
    expect(panel?.y).toBe(0);
    expect(panel?.x).toBe(0);
    expect(panel!.width).toBeGreaterThan(900);
    expect(panel!.y + panel!.height).toBeGreaterThanOrEqual(1080);
    const submit = page.locator('button[type="submit"]');
    await expect(submit).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 320, height: 740 });
    await page.getByRole("button", { name: "Language and easy mode" }).click();
    await expect(page.getByRole("combobox", { name: "Language" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByLabel("Email address").fill("not-an-email");
    await submit.click();
    await expect(page.locator("form:invalid")).toBeVisible();
    await page.locator("#password").fill("ExamplePassword123");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(page.locator("#password")).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test("two-factor sign-in masks credentials and lets the user return", async ({ page }) => {
  await page.route("**/api/auth/login", route => route.fulfill({ json: { mfaRequired: true } }));
  await page.goto("/login");
  await page.locator("#email").fill("example@example.org");
  await page.locator("#password").fill("ExamplePassword123");
  await page.getByRole("button", { name: "Show password" }).click();
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Verify your sign-in" })).toBeVisible();
  await expect(page.locator("#password")).toHaveAttribute("type", "password");
  await expect(page.locator("#password")).toBeDisabled();
  await page.locator("#totpCode").fill("123456");
  await page.getByRole("button", { name: "Use a different sign-in" }).click();
  await expect(page.locator("#email")).toBeEnabled();
  await expect(page.locator("#totpCode")).toHaveCount(0);
});
