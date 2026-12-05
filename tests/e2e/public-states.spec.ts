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
    await expect(page.getByRole("heading", { level: 1 })).toContainText("your family");
  });
}
