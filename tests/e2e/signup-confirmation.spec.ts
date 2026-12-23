import { expect, test } from "@playwright/test";

test("hosted registration and unconfirmed sign-in offer confirmation recovery", async ({ page }) => {
  const email = "new-user@example.org";
  await page.route("**/api/auth/register", route => route.fulfill({
    status: 201, json: { confirmation: "requested", user: { email } },
  }));
  await page.route("**/api/auth/login", route => route.fulfill({
    status: 403, json: { error: "Verify your email before signing in.", confirmationRequired: true },
  }));
  await page.route("**/api/auth/resend-confirmation", route => route.fulfill({ status: 429, json: {} }));
  await page.goto("/register");
  await page.locator("#fullName").fill("Test Owner");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("ExamplePassword123");
  await page.locator('input[name="adult"]').check();
  await page.locator('input[name="termsAccepted"]').check();
  await page.locator('input[name="privacyConsent"]').check();
  await page.getByRole("button", { name: "Create Estate Account" }).click();
  await expect(page.getByRole("heading", { name: "Verify your email" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("ExamplePassword123");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page.getByRole("button", { name: "Resend confirmation email" }).click();
  await expect(page.getByText(/Too many email requests/)).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
