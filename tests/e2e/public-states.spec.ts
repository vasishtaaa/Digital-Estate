import { expect, test } from "@playwright/test";

for (const width of [320, 768, 1440]) {
  test(`landing and recovery at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.getByRole("link", { name: /See how access works/ }).click();
    await expect(page).toHaveURL(/#example$/);
    await page.getByRole("button", { name: /Released to Spouse/ }).click();
    await expect(page.getByText("Unlocked (30d Grant)")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
    const response = await page.goto("/missing-estate-page");
    expect(response?.status()).toBe(404);
    await page.getByRole("link", { name: "Return home" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Protect what matters. Pass it on.");
  });
}

test("sign in is always visible and the landing menu opens and closes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible();
  const toggle = header.getByRole("button", { name: "Toggle navigation menu" });
  const panel = page.locator("#public-menu");
  await toggle.click();
  await expect(panel).toHaveCSS("transition-property", /grid-template-rows/);
  await expect(panel).toHaveCSS("opacity", "1");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCSS("opacity", "0");
  await expect(toggle).toBeFocused();
  await page.getByRole("link", { name: "Sign in to your vault" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("per-request script policy allows landing and sign-in hydration", async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      document.documentElement.dataset.cspViolation = event.violatedDirective;
    });
  });
  for (const path of ["/", "/login"]) {
    const response = await page.goto(path);
    expect(response?.headers()["content-security-policy"]).toContain("'nonce-");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (path === "/") {
      await page.getByRole("button", { name: /Released to Spouse/ }).click();
      await expect(page.getByText("Unlocked (30d Grant)")).toBeVisible();
    }
    expect(await page.locator("html").getAttribute("data-csp-violation")).toBeNull();
  }
});

test("the sign-in password can be revealed and masked without submitting", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/login");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("example-password");
  await expect(password).toHaveAttribute("type", "password");

  const show = page.getByRole("button", { name: "Show password" });
  await show.focus();
  await page.keyboard.press("Space");
  await expect(password).toHaveAttribute("type", "text");

  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toHaveValue("example-password");
});

test("landing motion responds to scroll, hover, and reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const progress = page.locator("[data-scroll-progress]");
  await expect(progress).toHaveCSS("display", "block");
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight / 2, behavior: "instant" }));
  await expect.poll(() => progress.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).a)).toBeGreaterThan(0.25);

  const button = page.getByRole("main").getByRole("link", { name: "Create your vault" }).first();
  const icon = button.locator("svg");
  await button.hover();
  await expect.poll(() => icon.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).e)).toBeGreaterThan(1);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(progress).toBeHidden();
  await expect(icon).toHaveCSS("transform", "none");
});
