import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  expect((await page.request.post("/api/demo", { data: { action: "reset" } })).ok()).toBeTruthy();
});

test("safety graph has keyboard navigation and a beneficiary simulation", async ({ page }) => {
  let resume!: () => void;
  const pending = new Promise<void>(resolve => { resume = resolve; });
  await page.route("**/api/trust-graph", async route => {
    await pending;
    await route.continue();
  });
  await page.goto("/dashboard/trust-graph");
  const loading = page.getByRole("heading", { name: "Loading trust graph…" });
  await expect(loading).toBeVisible();
  resume();
  await expect(loading).toBeHidden();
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

test("retired emergency card routes are unavailable", async ({ page }) => {
  for (const path of ["/dashboard/emergency-card", "/emergency-card/example", "/api/emergency-card", "/api/emergency-card/example"]) {
    expect((await page.request.get(path)).status(), path).toBe(404);
  }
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
