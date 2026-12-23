import { expect, test } from "@playwright/test";

test("administrator sign-in is separate and rejects a regular estate owner", async ({ page }) => {
  const email = "admin-portal-test-" + Date.now() + "@example.com";
  const password = "TestEstatePortal123!";
  const created = await page.request.post("/api/auth/register", { data: { adult: true, termsAccepted: true, privacyConsent: true, noticeVersion: "india-demo-v1", fullName: "Portal Test Owner", email, password } });
  expect(created.ok()).toBeTruthy();
  await page.context().clearCookies();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin-login(?:\?.*)?$/);
  await expect(page.getByRole("heading", { name: "Administrator sign in" })).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in as administrator" }).click();
  await expect(page.getByRole("alert").filter({hasText: "Invalid credentials"})).toContainText("Invalid credentials for this sign-in portal.");
  await page.getByRole("link", { name: "Return to personal sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
