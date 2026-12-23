import { expect, test } from "@playwright/test";

test("island follows theme and expands on hover or upward scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 1290, height: 600 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  expect((await page.request.post("/api/demo", { data: { action: "reset" } })).ok()).toBeTruthy();
  await page.goto("/dashboard");
  await expect(page.getByText("Open vault", { exact: true }).first()).toBeVisible();
  const bar = page.getByRole("banner");
  const width = () => bar.evaluate(el => el.getBoundingClientRect().width);
  const full = await width();
  expect(full).toBeGreaterThan(0.95 * await page.locator("main").evaluate(el => el.clientWidth));
  const tint = () => bar.evaluate(el => getComputedStyle(el).backgroundColor);
  const light = await tint();
  await bar.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect.poll(tint).not.toBe(light);
  await page.waitForFunction(() => !document.documentElement.style.getPropertyValue("--theme-origin"));
  await page.mouse.move(650, 440);
  await page.mouse.wheel(0, 250);
  await expect.poll(width).toBeLessThan(full * .8);
  await page.mouse.move(650, 35);
  await expect.poll(width).toBeCloseTo(full, 0);
  await page.mouse.move(650, 440);
  await expect.poll(width).toBeLessThan(full * .8);
  await page.mouse.wheel(0, -60);
  await expect.poll(width).toBeCloseTo(full, 0);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
});

test("collapsed sidebar contains scrolling and logout recovers from a failed request", async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 1290, height: 600 });
  expect((await page.request.post("/api/demo", { data: { action: "reset" } })).ok()).toBeTruthy();
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Open sidebar" })).toBeVisible();
  await expect(page.getByText("Open vault", { exact: true }).first()).toBeVisible();
  const rail = page.locator("#dashboard-sidebar");
  const bounds = (await rail.boundingBox())!;
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  const initialScroll = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 1200);
  await expect.poll(() => rail.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.mouse.wheel(0, 500);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => scrollY)).toBe(initialScroll);
  await page.evaluate(() => scrollTo({ top: 160, behavior: "instant" }));
  await page.mouse.wheel(0, -1200);
  await expect.poll(() => rail.evaluate(el => el.scrollTop)).toBe(0);
  await page.mouse.wheel(0, -500);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => scrollY)).toBe(160);
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/auth/logout", async route => {
    await hold;
    await route.fulfill({ status: 503 });
  }, { times: 1 });
  const logout = async () => {
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
  };
  await logout();
  await expect(page.getByRole("dialog", { name: "Signing you out" })).toBeVisible();
  release();
  await expect(page.getByText("Could not sign out").first()).toBeVisible();
  await logout();
  await expect(page).toHaveURL("/");
  await expect(page.locator('dialog[data-direction="out"]')).toBeHidden();
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
});

test("theme reveal starts at the active control and respects reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 1290, height: 692 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const route of ["/", "/login", "/dashboard"]) {
    if (route === "/dashboard") {
      expect((await page.request.post("/api/demo", { data: { action: "reset" } })).ok()).toBeTruthy();
    }
    await page.goto(route);
    const toggle = page.getByRole("button", { name: /Switch to (light|dark) mode/ });
    await expect(toggle).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const origin = await toggle.evaluate(button => {
      const rect = button.getBoundingClientRect();
      return (rect.left + rect.width / 2) + "px " + (rect.top + rect.height / 2) + "px";
    });
    await toggle.click();
    await page.waitForFunction(expected => {
      const root = document.documentElement;
      return root.style.getPropertyValue("--theme-origin") === expected &&
        document.getAnimations().some(animation => animation instanceof CSSAnimation && animation.animationName === "theme-reveal");
    }, origin, { timeout: 4000 });
    await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue("--theme-origin"))).toBe("");
    if (route !== "/login") {
      const preferences = page.getByRole("button", { name: "Language and easy mode" });
      await expect(page.getByRole("checkbox", { name: "Easy mode" })).toBeHidden();
      await preferences.click();
      await expect(page.getByRole("combobox", { name: "Language" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(preferences).toBeFocused();
    }
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  const theme = await page.locator("html").getAttribute("data-theme");
  await page.getByRole("button", { name: /Switch to (light|dark) mode/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme === "dark" ? "light" : "dark");
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--theme-origin"))).toBe("");
});

test("sign-in feedback, dashboard shortcuts and mobile navigation", async ({ page }) => {
  test.setTimeout(60000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const email = `motion.${Date.now()}@test.digitalestate.local`;
  const password = "EstateTests2026";
  const registration = await page.request.post("/api/auth/register", {
    data: { adult: true, termsAccepted: true, privacyConsent: true, noticeVersion: "india-demo-v1", fullName: "Mira Roy", email, password },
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
  const vault = page.locator('dialog[data-direction="in"]');
  await expect(vault).toHaveAttribute("data-ready", "false");
  await expect(vault).toHaveAttribute("data-entering", "true");
  const sizes = await vault.locator("[data-vault-camera]").evaluate(camera => {
    const origin = document.querySelector("[data-vault-origin]")!.getBoundingClientRect();
    const animations = camera.getAnimations();
    for (const animation of animations) animation.currentTime = 0;
    const start = camera.getBoundingClientRect();
    for (const animation of animations) animation.currentTime = 500;
    const expanded = camera.getBoundingClientRect();
    for (const animation of animations) animation.currentTime = 0;
    return { offset: Math.hypot(start.x - origin.x, start.y - origin.y), growth: expanded.width / start.width };
  });
  expect(sizes.offset).toBeLessThan(5);
  expect(sizes.growth).toBeGreaterThan(2);
  resume();
  await expect(vault).toHaveAttribute("data-ready", "true", { timeout: 20000 });
  await expect(vault).toBeHidden();
  await expect(page.getByRole("heading", { name: "Welcome back, Mira" })).toBeVisible({ timeout: 20000 });
  const setup = page.getByRole("list", { name: "Set up your vault, one step at a time" });
  await expect(setup.getByRole("link")).toHaveCount(3);
  await expect(setup.getByRole("link").first()).toHaveAttribute("href", "/dashboard/vault/new");
  await page.getByRole("button", { name: "I’m OK, check in", exact: true }).press("Enter");
  await expect(page.getByText("Safety check-in confirmed", { exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Quick access" }).getByRole("link")).toHaveCount(4);
  await expect(page.getByRole("link", { name: "Add asset", exact: true })).toHaveAttribute("href", "/dashboard/vault/new");
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveCSS("text-transform", "uppercase");
  await expect(page.getByRole("banner")).toHaveCSS("backdrop-filter", /estate-glass-refraction/);
  await expect(page.getByRole("button", { name: "Open sidebar" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("navigation", { name: "My estate" })).toHaveCount(0);
  const legacy = page.locator("#dashboard-sidebar").getByRole("link", { name: "Legacy Messages" });
  const label = page.getByRole("tooltip", { name: "Legacy Messages" });
  await legacy.hover();
  await expect(label).toBeVisible();
  const bubble = page.locator(".de-sidebar-label");
  await legacy.hover({ position: { x: 22, y: 10 } });
  await expect(bubble).toHaveCSS("translate", /-12px/);
  await legacy.hover({ position: { x: 22, y: 34 } });
  await expect(bubble).toHaveCSS("translate", / 12px/);
  await page.keyboard.press("Escape");
  await expect(label).toBeHidden();
  await legacy.focus();
  await expect(label).toBeVisible();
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
