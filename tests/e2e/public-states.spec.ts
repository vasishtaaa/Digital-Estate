import { expect, test } from "@playwright/test";
import { releaseExample } from "./landing-example";

test("the desktop landing page uses both edges of a wide viewport", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toBeVisible();
  expect(await heading.evaluate(el => el.getBoundingClientRect().left)).toBeLessThanOrEqual(64);
  const art = page.getByRole("img", { name: /family photograph/i });
  expect(await art.evaluate(el => window.innerWidth - el.getBoundingClientRect().right)).toBeLessThanOrEqual(64);
  const safeguards = page.getByRole("list", { name: "Vault safeguards" });
  await expect(safeguards).toBeInViewport({ ratio: 0.99 });
  expect(await safeguards.evaluate(el => el.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(1078);
});

test("the family story keeps the deed sealed and resets to Eleanor", async ({ page }) => {
  await page.goto("/");
  const next = page.getByRole("button", { name: "Next stage" });
  await next.click();
  await expect(page.getByText("Two people must verify the request")).toBeVisible();
  await next.click();
  await expect(page.getByText("The 48-hour wait begins")).toBeVisible();
  await next.click();
  await expect(page.getByText(/property deed Eleanor assigned to her sibling stays sealed/)).toBeVisible();
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(page.getByText("Only Eleanor can open the policy")).toBeVisible();
});

test("access preview follows choices and turns through repeated laps", async ({ page }) => {
  await page.setViewportSize({ width: 790, height: 732 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#access-preview");
  const preview = page.locator("#access-preview");
  const dial = preview.getByRole("button", { name: /Turn dial/ });
  const documentChoice = preview.getByRole("combobox", { name: "Document" });
  await documentChoice.press("Enter");
  await expect(page.getByRole("option", { name: "Life insurance policy" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("option", { name: "Personal letter" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(documentChoice).toHaveText(/Personal letter/);
  await preview.getByRole("combobox", { name: "Recipient" }).click();
  await page.getByRole("option", { name: "A close friend" }).click();
  await preview.getByRole("combobox", { name: "Wait after approval" }).click();
  await page.getByRole("option", { name: "7 days" }).click();
  await expect(preview).toContainText("Only you can open your personal letter");
  for (let lap = 0; lap < 2; lap++) {
    await dial.press("ArrowRight");
    await expect(preview).toContainText("stays sealed for 7 days");
    await dial.press("ArrowRight");
    await expect(preview).toContainText("A close friend can open your personal letter");
    await dial.press("ArrowRight");
    await expect(preview).toContainText("1 / 3 · Sealed");
  }
  await dial.scrollIntoViewIfNeeded();
  const box = (await dial.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 10, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 10 + box.width * .56, y, { steps: 12 });
  await page.mouse.up();
  await expect(preview).toContainText("3 / 3 · Released");
  await dial.click();
  await expect(preview).toContainText("1 / 3 · Sealed");
  await preview.getByRole("button", { name: "Reset" }).click();
  await expect(documentChoice).toHaveText(/Life insurance policy/);
  await preview.getByRole("button", { name: "Play access preview" }).click();
  await expect(preview).toContainText("2 / 3 · Waiting", { timeout: 8000 });
  await preview.getByRole("button", { name: "Stop preview" }).click();
  await expect(preview).toContainText("2 / 3 · Waiting");
});

for (const width of [320, 768, 1440]) {
  test(`landing and recovery at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeAttached();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.getByRole("link", { name: /See how access works/ }).click();
    await expect(page).toHaveURL(/#example$/);
    await releaseExample(page);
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
      await releaseExample(page);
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
  await page.setViewportSize({ width: 788, height: 692 });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight / 2, behavior: "instant" }));
  const header = page.getByRole("banner");
  await expect(header).toBeInViewport();
  await expect(page.locator("[data-scroll-progress]")).toHaveCount(0);
  const center = (element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    return rect.top + rect.height / 2;
  };
  const logo = header.locator('a[href="/"] > span').first();
  expect(Math.abs(await logo.evaluate(center) - await header.evaluate(center))).toBeLessThan(1);

  const button = page.getByRole("main").getByRole("link", { name: "Create your vault" }).first();
  const icon = button.locator("svg");
  await button.hover();
  await expect.poll(() => icon.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).e)).toBeGreaterThan(1);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(icon).toHaveCSS("transform", "none");
});
