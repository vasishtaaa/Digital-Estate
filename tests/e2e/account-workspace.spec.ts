import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  expect((await page.request.post("/api/demo", { data: { action: "reset" } })).ok()).toBeTruthy();
});

async function inbox(page: Page) {
  const messages = [
    { id: "a", title: "Marcus accepted your invitation", message: "You can now assign records to Marcus.", action_url: "/dashboard/beneficiaries", is_read: false },
    { id: "b", title: "Your check-in is coming up", message: "Confirm you’re safe or review your schedule.", action_url: "/dashboard/checkins", is_read: false },
  ];
  await page.route("**/api/notifications*", async route => {
    const request = route.request();
    if (request.method() === "PATCH") {
      const body = request.postDataJSON();
      for (const item of messages) if (body.markAll || body.notificationId === item.id) item.is_read = true;
      return route.fulfill({ json: { ok: true } });
    }
    const older = new URL(request.url()).searchParams.has("cursor");
    return route.fulfill({ json: {
      notifications: [{ ...messages[older ? 1 : 0], created_at: new Date().toISOString() }],
      unreadCount: messages.filter(item => !item.is_read).length,
      nextCursor: older ? null : "older",
    } });
  });
}

test("account pages fit phones and full-width desktops", async ({ page, context, baseURL }) => {
  test.setTimeout(120000);
  await inbox(page);
  for (const width of [1440, 390, 790, 320, 1920]) {
    const theme = width === 390 || width === 1920 ? "light" : "dark";
    await context.addCookies([{ name: "de-theme", value: theme, url: baseURL! }]);
    await page.setViewportSize({ width, height: 930 });
    for (const [route, ready] of Object.entries({
      notifications: "main section h2", activity: "main input[type=search]", settings: "#sFullName",
    })) {
      await page.goto("/dashboard/" + route);
      await page.locator(ready).first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (route === "notifications") {
        await page.getByRole("button", { name: "Load older" }).click();
        await expect(page.locator("main li")).toHaveCount(2);
      }
      if (width === 390 || width === 1440) {
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect.soft(results.violations.filter(v => v.impact === "serious" || v.impact === "critical")
          .map(v => [v.id, v.nodes.map(n => n.target)]), route + theme).toEqual([]);
      }
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), route + width).toBeLessThanOrEqual(width);
      if (width >= 1440) expect(await page.locator("main").evaluate(el => el.getBoundingClientRect().right)).toBeGreaterThan(width - 32);
    }
  }
});

test("unread filter and mark as read stay in sync", async ({ page }) => {
  await inbox(page);
  await page.goto("/dashboard/notifications");
  await page.getByRole("button", { name: /^Unread/ }).click();
  await page.getByRole("button", { name: "Mark as read" }).first().click();
  await expect(page.getByText("More unread updates")).toBeVisible();
  await page.getByRole("button", { name: "Load older" }).click();
  await expect(page.getByText("Your check-in is coming up")).toBeVisible();
  await page.getByRole("button", { name: "Mark all read" }).click();
  await expect(page.getByText("You’re caught up")).toBeVisible();
  await page.getByRole("button", { name: "All updates" }).click();
  await expect(page.locator("main li").first()).toBeVisible();
});

test("activity search limits exports to matching events", async ({ page }) => {
  await page.goto("/dashboard/activity");
  const search = page.getByRole("searchbox", { name: "Search loaded events" });
  await search.fill("unmatched-event-name");
  await expect(page.getByText("No matching activity")).toBeVisible();
  const download = page.getByRole("button", { name: "Export loaded events" });
  await expect(download).toBeDisabled();
  await search.clear();
  const file = page.waitForEvent("download");
  await download.click();
  expect((await file).suggestedFilename()).toBe("digitalestate-activity.csv");
});

test("settings save the profile and allow cancelling sign out", async ({ page }) => {
  await page.goto("/dashboard/settings");
  await page.locator("#sPref").fill("Ellie");
  await page.getByRole("button", { name: "Save Profile" }).click();
  await expect(page.getByText("Account settings updated").first()).toBeVisible();
  await page.reload();
  await expect(page.locator("#sPref")).toHaveValue("Ellie");
  await page.getByRole("button", { name: "Sign out everywhere" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("#sPref")).toBeVisible();
});

test("signing out everywhere returns to the landing page", async ({ page }) => {
  await page.goto("/dashboard/settings");
  await page.getByRole("button", { name: "Sign out everywhere" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByLabel("Type SIGN OUT to continue").fill("SIGN OUT");
  await dialog.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.locator('dialog[data-direction="out"]')).toBeHidden();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?/);
});

test("security refresh and a failed save preserve profile edits", async ({ page }) => {
  let enabled = false;
  await page.route("**/api/auth/me", async route => {
    if (route.request().method() === "PATCH") return route.fulfill({ status: 400, json: {} });
    const response = await route.fetch();
    const data = await response.json();
    data.user.mfa_enabled = enabled;
    await route.fulfill({ response, json: data });
  });
  await page.route("**/api/auth/mfa", async route => {
    enabled = route.request().postDataJSON().action === "confirm";
    await route.fulfill({ json: enabled ? { ok: true } : { secret: "DEMO", otpauthUri: "demo" } });
  });
  await page.goto("/dashboard/settings");
  await page.locator("#sPref").fill("Unsaved name");
  await page.getByRole("button", { name: "Set Up Authenticator App" }).click();
  await page.locator("#totpVerify").fill("123456");
  await page.getByRole("button", { name: "Verify & Enable MFA" }).click();
  await expect(page.locator("#disablePassword")).toBeVisible();
  await expect(page.locator("#sPref")).toHaveValue("Unsaved name");
  await page.getByRole("button", { name: "Save Profile" }).click();
  await expect(page.getByText("Profile wasn’t saved").first()).toBeVisible();
  await expect(page.locator("#sPref")).toHaveValue("Unsaved name");
});
