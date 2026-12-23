import { expect, test } from "@playwright/test";

test("one photograph stays beside the story without taking over the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const photo = page.getByRole("img", { name: /family photograph/i });
  await expect(photo).toBeInViewport();
  const original = await photo.evaluate(el => getComputedStyle(el).transform);
  for (const y of [350, 740, 420, 0]) {
    await page.evaluate(top => window.scrollTo({ top, behavior: "instant" }), y);
    await expect(photo).toBeInViewport();
    const box = await photo.boundingBox();
    expect(box!.width).toBeLessThan(1440);
    if (y === 740) {
      await expect(page.locator("#family-story")).toBeInViewport();
      await expect.poll(() => photo.evaluate(el => getComputedStyle(el).transform)).not.toEqual(original);
    }
  }
  await expect.poll(() => photo.evaluate(el => getComputedStyle(el).transform)).toEqual(original);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(photo).toHaveCSS("transform", "none");
});

test("phone layout and demo policies are accessible from the footer", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  for (const href of ["/privacy", "/terms", "/contact"]) {
    await page.locator('footer a[href="' + href + '"]').click();
    await expect(page.locator("main h1")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
  await page.goto("/register");
  for (const name of ["adult", "privacyConsent", "termsAccepted"]) {
    const field = page.locator('input[name="' + name + '"]');
    await expect(field).not.toBeChecked();
    await expect(field).toHaveJSProperty("required", true);
  }
});

test("the landing preloader plays, dismisses and respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator("[data-intro][data-playing]")).toBeVisible();
  await expect(page.locator("[data-intro]")).toHaveCount(0, { timeout: 9000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.locator("[data-intro]")).toBeHidden();
});

test("the complete mobile wordmark stays visible when scrolling past the intro", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("[data-playing]")).toBeVisible();
  await page.mouse.wheel(0, 360);
  await expect(page.locator("[data-intro]")).toHaveCount(0, { timeout: 1500 });
  const header = page.getByRole("banner");
  for (const width of [390, 320, 360, 430, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(header.getByText("Legacy Vault", { exact: true })).toBeInViewport();
    const brand = await header.locator('a[href="/"]').boundingBox();
    const login = await header.getByRole("link", { name: "Sign in" }).boundingBox();
    expect(brand!.x + brand!.width).toBeLessThan(login!.x);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("the intro starts and clears before delayed hydration without replaying", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  let resume!: () => void;
  const blocked = new Promise<void>(resolve => { resume = resolve; });
  await page.route("**/_next/static/**/*.js*", async route => {
    await blocked;
    await route.continue();
  });
  try {
    await page.goto("/", { waitUntil: "commit" });
    const intro = page.locator("[data-intro]");
    await expect(intro).toBeVisible();
    await expect(intro.locator("svg").first()).toBeVisible();
    await expect(intro).toHaveCSS("visibility", "hidden", { timeout: 4500 });
    await expect(page.locator("main h1")).toBeInViewport();
  } finally {
    resume();
  }
  await expect(page.locator("[data-intro]")).toHaveCount(0, { timeout: 12000 });
});

test("a deep link goes straight to the requested story", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/#example");
  await expect(page.locator("[data-intro]")).toBeHidden();
  await expect(page.locator("#family-story")).toBeInViewport();
});
