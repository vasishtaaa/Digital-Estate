import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const reset = await page.request.post("/api/demo", { data: { action: "reset" } });
  expect(reset.ok()).toBeTruthy();
});

test("letters stay private while switching, saving and sealing", async ({ page }) => {
  await page.goto("/dashboard/legacy-messages");
  const draft = page.getByRole("button", { name: "Save encrypted draft" });
  await expect(draft).toBeDisabled();
  await page.locator("#recipient").click();
  await page.getByRole("option", { name: /Marcus/ }).click();
  await page.locator("#mTitle").fill("An afternoon in the orchard");
  const body = "I remember the first time we picked apples together.";
  await page.locator("#mBody").fill(body);
  await page.getByLabel("Attach a file").setInputFiles({ name: "memory.txt", mimeType: "text/plain", buffer: Buffer.from("An afternoon") });
  await page.locator("#letters li button").first().click();
  await page.getByRole("button", { name: "Continue writing" }).click();
  await expect(page.locator("#mBody")).toHaveValue(body);
  await expect(page.getByText("memory.txt")).toBeVisible();
  await page.getByRole("button", { name: "Seal this message" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Marcus Vance");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await draft.click();
  const panel = page.locator("#letter-panel");
  await expect(panel.getByRole("heading")).toHaveText("An afternoon in the orchard");
  await expect(panel.getByText(body)).toHaveCount(0);
  await panel.getByRole("button", { name: "Open letter" }).click();
  await expect(panel.getByText(body)).toBeVisible();
  await panel.getByRole("button", { name: "Hide letter" }).click();
  await expect(panel.getByText(body)).toHaveCount(0);
  await panel.getByRole("button", { name: "Seal message" }).click();
  await dialog.getByRole("button", { name: "Seal message" }).click();
  await expect(panel.getByText("sealed", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Delete letter" }).click();
  await dialog.getByRole("button", { name: "Delete letter" }).click();
  await expect(page.getByText("An afternoon in the orchard")).toHaveCount(0);
});

test("selecting a person and revoking a specific asset", async ({ page }) => {
  await page.goto("/dashboard/beneficiaries");
  const person = page.locator("main li").filter({ hasText: "Marcus Vance" }).first();
  await person.getByRole("button", { name: "Assign asset" }).click();
  await expect(page.locator("#pBen")).toContainText("Marcus Vance");
  await page.locator("#pAsset").click();
  await page.getByRole("option", { name: /Passport/ }).click();
  await expect(page.locator("#pLvl")).toHaveText("View only");
  await page.getByRole("button", { name: "Save assignment" }).click();
  await person.locator("summary").click();
  const row = person.locator("details > div").filter({ hasText: "Passport" });
  await expect(row).toContainText("View only");
  await page.locator("#pAsset").click();
  await page.getByRole("option", { name: /Passport/ }).click();
  await page.locator("#pLvl").click();
  await page.getByRole("option", { name: "Download only" }).click();
  await page.getByRole("button", { name: "Update permission" }).click();
  await expect(row).toContainText("Download only");
  await row.getByRole("button", { name: "Revoke" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Marcus Vance");
  await dialog.getByRole("button", { name: "Revoke permission" }).click();
  await expect(row).toHaveCount(0);
  await person.getByRole("button", { name: "Remove Marcus Vance" }).click();
  await dialog.getByRole("button", { name: "Revoke access" }).click();
  await expect(person.getByText("revoked", { exact: true })).toBeVisible();
});

for (const route of ["beneficiaries", "verifiers"]) {
  test(route + " invitation and copy action", async ({ page }) => {
    await page.goto("/dashboard/" + route);
    const form = page.locator("main form").first();
    await form.locator("#fullName").fill("Avery Chen");
    await form.locator("#email").fill("avery@example.org");
    await form.locator("#relationship").fill("Friend");
    await page.route("**/api/" + route, request => request.request().method() === "POST"
      ? request.fulfill({ status: 201, json: { invitationUrl: "/invitations/accept?token=sample" } })
      : request.continue());
    await form.getByRole("button", { name: "Send invitation" }).click();
    await expect(form.getByRole("button", { name: "Copy invitation link" })).toBeVisible();
    await expect(form.getByText("Invitation for Avery Chen")).toBeVisible();
  });
}

test("verifier removal updates approval readiness", async ({ page }) => {
  await page.goto("/dashboard/verifiers");
  const panel = page.getByRole("main");
  await panel.getByRole("button", { name: /^Remove / }).first().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove verifier" }).click();
  await expect(panel.getByText("You need 1 more verifier")).toBeVisible();
});

test("empty directory, failed refresh and long names fit on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 790 });
  await page.route("**/api/beneficiaries", route => route.fulfill({ status: 503, json: {} }));
  await page.goto("/dashboard/beneficiaries");
  await expect(page.getByText("Couldn’t load your people")).toBeVisible();
  await page.route("**/api/beneficiaries", route => route.fulfill({ json: {
    estate: { id: "sample" }, beneficiaries: [], permissions: [],
  }}));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(/Invite someone you want/)).toBeVisible();
  await page.route("**/api/beneficiaries", route => route.fulfill({ json: {
    estate: { id: "sample" }, permissions: [], beneficiaries: [
      { id: "a", full_name: "Alex".repeat(28), status: "accepted", relationship: "Friend" },
      { id: "b", full_name: "Removed Person", status: "revoked", relationship: "Sibling" },
      { id: "c", full_name: "Declined Person", status: "declined", relationship: "Sibling" },
    ],
  }}));
  await page.reload();
  await page.getByRole("button", { name: "Assign asset" }).first().click();
  await expect(page.locator("#pBen")).toContainText("Alex");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.locator("#pBen").click();
  await expect(page.getByRole("option")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
