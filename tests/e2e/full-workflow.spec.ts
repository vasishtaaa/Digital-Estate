import { expect, test } from "@playwright/test";
import { demoFixturePassword } from "./demo-fixture";

test.describe("DigitalEstate Full UI & Security E2E", () => {
  test("real registration, vault creation, demo 17-step workflow, admin console, and emergency card", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // 1. Public pages & interactive Policy Specimen
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Protect what matters. Pass it on." })
    ).toBeVisible();
    await page.getByRole("button", { name: /4\. Released to Spouse/i }).click();
    await expect(page.getByText("Unlocked (30d Grant)")).toBeVisible();
    await page.getByRole("link", { name: "Security & Privacy" }).first().click();
    await expect(
      page.getByRole("heading", { name: "AES-256-GCM & HKDF Keys" })
    ).toBeVisible();

    // 2. Real User Registration & Vault Asset Creation
    const uniqueEmail = `e2e.${Date.now()}@test.digitalestate.local`;
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Rohan Kulkarni");
    await page.getByLabel("Email address").fill(uniqueEmail);
    await page
      .getByLabel("Estate vault name (optional)")
      .fill("Kulkarni Legacy Vault");
    await page.getByLabel(/Password/).fill("VaultSecure2026");
    await page.getByRole("button", { name: /Create Estate Account/i }).click();
    await page.waitForURL("**/dashboard");
    await expect(
      page.getByRole("heading", { name: "Welcome back, Rohan" })
    ).toBeVisible();

    await page.request.post("/api/auth/logout");
    await page.goto("/login");
    await page.getByLabel("Email address").fill(uniqueEmail);
    await page.getByLabel("Password", { exact: true }).fill("VaultSecure2026");
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Welcome back, Rohan" })).toBeVisible();

    await page.goto("/dashboard/vault/new");
    await page.getByLabel("Asset Name").fill("Family Medical Insurance");
    await page.getByLabel("Institution / Issuer").fill("Aegis Assurance");
    await page.getByLabel("Masked Reference Number").fill("POL-****-3310");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: /Save Encrypted Asset/i }).click();
    await page.waitForURL("**/dashboard/vault/*");
    await expect(
      page.getByRole("heading", { name: "Family Medical Insurance" })
    ).toBeVisible();

    // 3. Demo Lab: Reset & inspect Owner Dashboard + Trust Graph + Emergency Card
    await page.goto("/demo");
    await expect(
      page.getByRole("heading", {
        name: "DigitalEstate Demonstration Control Panel",
      })
    ).toBeVisible();

    const resetPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/demo") && res.request().method() === "POST"
    );
    await page.getByRole("button", { name: "Reset Demo Data" }).click();
    const resetRes = await resetPromise;
    expect(resetRes.status()).toBe(200);
    await expect(
      page.getByText("eleanor.vance@demo.digitalestate.local").first()
    ).toBeVisible();

    await page.getByRole("button", { name: /Enter Portal/i }).first().click();
    await page.waitForURL("**/dashboard");
    await expect(
      page.getByRole("heading", { name: "Welcome back, Eleanor" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Estate Readiness Score" })
    ).toBeVisible();

    await page.goto("/dashboard/trust-graph");
    await expect(
      page.getByRole("heading", { name: "Plan health and trust graph" })
    ).toBeVisible();

    await page.goto("/dashboard/emergency-card");
    await expect(
      page.getByAltText("QR code for your emergency card")
    ).toBeVisible();

    // 4. Unauthorized access probe in Demo Lab
    await page.goto("/demo");
    await page
      .getByRole("button", {
        name: /Run Unauthorized Cross-Beneficiary Download Probe/i,
      })
      .click();
    await expect(page.getByText(/BLOCKED \(403\)/)).toBeVisible();

    // 5. Simulate missed check-in & grace expiration (verify NO auto-release)
    await page
      .getByRole("button", { name: /Trigger Missed Safety Check-in/i })
      .click();
    await expect(page.getByText("overdue").first()).toBeVisible();
    await page
      .getByRole("button", { name: /Expire Grace Period/i })
      .click();
    await expect(page.getByText("verification required").first()).toBeVisible();

    // 6. Switch to Beneficiary 1 (Marcus) and submit emergency request
    await page.getByRole("button", { name: /Enter Portal/i }).nth(1).click();
    await page.waitForURL("**/beneficiary");
    await expect(
      page.getByRole("heading", { name: "Vance Family Legacy Vault [DEMO]" })
    ).toBeVisible();
    await expect(page.getByText("Locked").first()).toBeVisible();

    await page.getByRole("tab", { name: "Request access" }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page
      .getByPlaceholder("Provide verifiable context for the trusted verifiers...")
      .fill("Emergency hospitalization confirmed; submitting life insurance claim.");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page
      .getByRole("button", { name: /Submit Emergency Request/i })
      .click();
    await expect(page.getByText("awaiting verification").first()).toBeVisible();

    // 7. Verifier 1 (Arthur) & Verifier 2 (Priya) approve independently
    await page.goto("/demo");
    await page.getByRole("button", { name: /Enter Portal/i }).nth(3).click();
    await page.waitForURL("**/verifier");
    await page
      .getByRole("button", { name: /Approve Request/i })
      .first()
      .press("Enter");
    await page.getByRole("alertdialog").getByRole("button", { name: "Confirm approval" }).press("Enter");
    await expect(
      page.getByText("Your independent vote has already been recorded.")
    ).toBeVisible();

    await page.goto("/demo");
    await page.getByRole("button", { name: /Enter Portal/i }).nth(4).click();
    await page.waitForURL("**/verifier");
    await page
      .getByRole("button", { name: /Approve Request/i })
      .first()
      .click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Confirm approval" }).click();
    await expect(page.getByText("approved").first()).toBeVisible();

    // 8. Complete Waiting Period & Release in Demo Lab
    await page.goto("/demo");
    await page
      .getByRole("button", {
        name: /Complete Waiting Period & Release Assets/i,
      })
      .click();
    await expect(page.getByText("access_released").or(page.getByText("access released"))).toBeVisible();

    // 9. Beneficiary 1 sees Released assets & Legacy message
    await page.getByRole("button", { name: /Enter Portal/i }).nth(1).click();
    await page.waitForURL("**/beneficiary");
    await expect(page.getByText("Released").first()).toBeVisible();
    await page.getByRole("tab", { name: "Messages for you" }).click();
    await expect(
      page.getByText("Personal Letter & Family Guidance for Marcus")
    ).toBeVisible();

    // 10. Beneficiary 2 (Claire) STILL cannot see Marcus's Insurance Policy
    await page.goto("/demo");
    await page.getByRole("button", { name: /Enter Portal/i }).nth(2).click();
    await page.waitForURL("**/beneficiary");
    await expect(
      page.getByText("Horizon Mutual Term Life Policy")
    ).toHaveCount(0);

    // 11. System Administrator Console
    await page.goto("/login");
    await page.getByRole("link", { name: "Sign in as admin" }).click();
    await expect(page.getByRole("heading", { name: "Administrator sign in" })).toBeVisible();
    await page.getByLabel("Email address").fill("secops.admin@demo.digitalestate.local");
    await page.getByLabel("Password", { exact: true }).fill(demoFixturePassword);
    await page.getByRole("button", { name: "Sign in as administrator" }).click();
    await page.waitForURL("**/admin");
    await expect(
      page.getByRole("heading", { name: "System Administrator Console" })
    ).toBeVisible();
    const adminNav = page.getByRole("navigation", { name: "Admin navigation" });
    await expect(adminNav).toBeVisible();
    await expect(page.getByRole("navigation", { name: "My estate" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Account management" })).toBeVisible();
    await expect(page.getByRole("cell", { name: /eleanor.vance@demo.digitalestate.local/ })).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Search accounts" });
    await search.fill("eleanor.vance");
    await expect(page.getByRole("cell", { name: /eleanor.vance@demo.digitalestate.local/ })).toBeVisible();
    await expect(page.getByRole("cell", { name: /marcus.vance@demo.digitalestate.local/ })).toHaveCount(0);
    await search.fill("no-matching-account");
    await expect(page.getByText("No matching accounts.")).toBeVisible();
    await search.clear();
    await page.setViewportSize({ width: 320, height: 812 });
    await adminNav.getByRole("link", { name: "Audit events" }).click();
    await expect(page).toHaveURL(/\/admin#audit$/);
    await expect(page.getByRole("heading", { name: "Recent security audit events" })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin-login\?next=%2Fadmin$/);

    // 12. Mobile responsiveness on 375x812
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Toggle navigation menu" })
    ).toBeVisible();
  });
});

test("landing navigation and the release example work at narrow and wide widths", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width < 768) {
      const menu = page.getByRole("button", { name: "Toggle navigation menu" });
      await menu.click();
      await expect(page.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
      await menu.click();
    }
    await page.getByRole("link", { name: "See how access works" }).click();
    const released = page.getByRole("button", { name: /Released to Spouse/ });
    await released.click();
    await expect(released).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Unlocked (30d Grant)")).toBeVisible();
  }
});
