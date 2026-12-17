import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  expect((await page.request.post("/api/demo", { data: { action: "reset" } })).ok()).toBeTruthy();
});

test("safety graph has keyboard navigation and a beneficiary simulation", async ({ page }) => {
  await page.goto("/dashboard/trust-graph");
  const picker = page.getByRole("combobox", { name: "Explore connections" });
  await expect(picker).toContainText("owner");
  await picker.press("Enter");
  await page.getByRole("option", { name: /beneficiary.*Marcus/i }).click();
  await expect(picker).toContainText("Marcus");
  await page.locator("#simulation-beneficiary").click();
  await page.getByRole("option", { name: /Claire/i }).click();
  await expect(page.locator("#simulation ol")).toContainText("Claire");
});

test("safety confirmation preserves an unsaved schedule", async ({ page }) => {
  await page.goto("/dashboard/checkins");
  const grace = page.locator("#graceDays");
  const original = await grace.inputValue();
  const changed = original === "4" ? "5" : "4";
  await grace.fill(changed);
  const refreshed = page.waitForResponse(r => r.url().endsWith("/api/checkins") && r.request().method() === "GET");
  await page.getByRole("button", { name: "Confirm I Am Safe Now" }).click();
  expect((await refreshed).ok()).toBeTruthy();
  await expect(grace).toHaveValue(changed);
  await page.getByRole("button", { name: "Reset edits" }).click();
  await expect(grace).toHaveValue(original);
});

test("safety card separates unsaved edits from the public QR code", async ({ page }) => {
  await page.goto("/dashboard/emergency-card");
  const qr = page.getByAltText("QR code for your emergency card");
  await expect(qr).toBeVisible();
  await page.getByRole("button", { name: "Replace QR code" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.locator("#cardActive").uncheck();
  await expect(qr).toBeVisible();
  await expect(page.getByText(/Visibility changes take effect/)).toBeVisible();
  const save = page.getByRole("button", { name: "Save and generate QR code" });
  await save.click();
  await expect(page.getByText("Public access revoked", { exact: false }).first()).toBeVisible();
  await expect(qr).toHaveCount(0);
  await page.locator("#cardActive").check();
  await save.click();
  await expect(qr).toBeVisible();
});

test("safety requests keep waiting and active access distinct", async ({ page }) => {
  const request = {
    id: "pending", beneficiaryName: "Example recipient", status: "approved",
    reason: "medical_emergency", votes: [{ decision: "approve" }], evidence: [],
    requestedAssets: [{ id: "letter", name: "Personal letter" }],
    required_approvals_snapshot: 1, waiting_period_hours_snapshot: 24,
    submitted_at: new Date().toISOString(), waiting_period_ends_at: new Date(Date.now() + 60000).toISOString(),
  };
  await page.route("**/api/requests?scope=owner", route => route.fulfill({ json: { requests: [
    request, { ...request, id: "granted", status: "access_granted",
      activeGrants: [{ id: "grant", assetId: "letter", expiresAt: new Date(Date.now() + 60000).toISOString() }] },
  ] } }));
  await page.goto("/dashboard/requests");
  await page.getByRole("tab", { name: /Waiting 1/ }).click();
  await expect(page.getByRole("button", { name: "Cancel request" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Release access" })).toHaveCount(0);
  await page.getByRole("tab", { name: /Active 1/ }).click();
  await expect(page.getByRole("button", { name: "Revoke access" })).toBeVisible();
});
