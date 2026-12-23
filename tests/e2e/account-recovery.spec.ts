import { expect, test } from "@playwright/test";

test("recovery and admin forms use the full account layout", async ({ page }) => {
  for (const route of ["/forgot-password", "/reset-password", "/admin-login"]) {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(route);
    await expect(page.locator("main aside")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const panel = await page.locator("main aside").boundingBox();
    expect(panel?.x).toBe(0);
    expect(panel?.y).toBe(0);
    expect(panel!.width).toBeGreaterThan(900);
    await expect(page.locator('button[type="submit"]')).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 320, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await expect(page.getByRole("link", { name: "Home", exact: true })).toBeVisible();
  }
});

test("recovery retries after failure and accepts the recovery link", async ({ page }) => {
  let attempt = 0;
  await page.route("**/api/auth/forgot-password", route => ++attempt === 1
    ? route.fulfill({ status: 429, json: { error: "Try later" } })
    : route.fulfill({ json: { message: "Check your inbox." } }));
  await page.goto("/forgot-password");
  await page.locator("#email").fill("reader@example.org");
  const request = page.getByRole("button", { name: "Request Reset Link" });
  await request.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("try again later");
  await request.click();
  await expect(page.getByText("Check your inbox.")).toBeVisible();
  await page.goto("/reset-password?token_hash=sample&type=recovery");
  await expect(page.locator("#token")).toHaveCount(0);
  await page.route("**/api/auth/reset-password", route => route.abort(), { times: 1 });
  await page.locator("#newPassword").fill("TestPassword2026!");
  const submit = page.getByRole("button", { name: "Reset Password" });
  await submit.click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Check your connection");
  await page.route("**/api/auth/reset-password", route => {
    expect(route.request().postDataJSON().token).toBe("recovery:sample");
    return route.fulfill({ json: { ok: true } });
  });
  await submit.click();
  await expect(page).toHaveURL(/\/login$/);
});

test("administrator can return from the code prompt", async ({ page }) => {
  await page.route("**/api/auth/admin-login", route => route.fulfill({ json: { mfaRequired: true } }));
  await page.goto("/admin-login");
  await page.locator("#email").fill("admin@example.org");
  await page.locator("#password").fill("ExamplePassword123");
  await page.getByRole("button", { name: "Sign in as administrator" }).click();
  await expect(page.locator("#totpCode")).toBeFocused();
  await expect(page.locator('dialog[data-direction="in"]')).toHaveCount(0);
  await expect(page.locator("#password")).toHaveCount(0);
  await page.getByRole("button", { name: "Use a different sign-in" }).click();
  await expect(page.locator("#password")).toHaveAttribute("type", "password");
});

test("personal sign-in releases focus for MFA without playing the unlock animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/auth/login", route => route.fulfill({ json: { mfaRequired: true } }));
  await page.goto("/login");
  await page.locator("#email").fill("owner@example.org");
  await page.locator("#password").fill("ExamplePassword123");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page.locator("#totpCode")).toBeFocused();
  await expect(page.locator('dialog[data-direction="in"]')).toHaveCount(0);
  await page.getByRole("link", { name: /DigitalEstate Legacy Vault home/i }).click();
  await expect(page).toHaveURL("/");
  await expect(page.locator('dialog[data-direction="in"]')).toHaveCount(0);
});

test("invited users keep the inbox destination without forwarding the token", async ({ page }) => {
  await page.goto("/invitations/accept?token=example-only");
  await expect(page).toHaveURL(/\/login\?next=%2Finvitations%2Faccept$/);
  await page.locator('main a[href^="/register"]').click();
  await expect(page).toHaveURL(/\/register\?next=\/invitations\/accept$/);
  await page.route("**/api/invitations/respond", route => route.fulfill({ status: 403, json: {} }), { times: 1 });
  await page.locator("#fullName").fill("Invited Owner");
  await page.locator("#email").fill("invite." + Date.now() + "@test.digitalestate.local");
  await page.locator("#password").fill("ExamplePassword123");
  await page.locator('input[name="adult"]').check();
  await page.locator('input[name="termsAccepted"]').check();
  await page.locator('input[name="privacyConsent"]').check();
  await page.getByRole("button", { name: "Create Estate Account" }).click();
  await expect(page).toHaveURL(/\/invitations\/accept$/);
  await expect(page.getByText("Verify your email to see invitations")).toBeVisible();
  await expect(page.getByText("No invitations found for your email")).toHaveCount(0);
  await page.route("**/api/invitations/respond", route => route.fulfill({ json: { invitations: [] } }));
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByText("No invitations found for your email")).toBeVisible();
});
