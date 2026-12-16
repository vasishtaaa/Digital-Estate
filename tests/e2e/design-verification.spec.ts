import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:3100";
const themes = ["light", "dark"] as const;
const publicRoutes = ["/", "/about", "/how-it-works", "/security", "/demo", "/login", "/register", "/forgot-password", "/reset-password", "/dev/ui"];
const ownerRoutes = [
  "/dashboard", "/dashboard/vault", "/dashboard/vault/new", "/dashboard/legacy-messages", "/dashboard/beneficiaries",
  "/dashboard/verifiers", "/dashboard/trust-graph", "/dashboard/checkins", "/dashboard/requests", "/dashboard/emergency-card",
  "/dashboard/notifications", "/dashboard/activity", "/dashboard/settings", "/invitations/accept",
];

async function demo(page: Page, action: string, data: Record<string, string> = {}) {
  const response = await page.request.post("/api/demo", { data: { action, ...data } });
  expect(response.status(), action).toBe(200);
}

async function openPage(page: Page, path: string, status = 200) {
  const response = await page.goto(path);
  expect(response?.status()).toBe(status);
  expect(new URL(page.url()).pathname).toBe(path);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
}

async function prepareRequest(page: Page) {
  await demo(page, "simulate_grace_expired");
  await demo(page, "switch_user", { accountKey: "beneficiary1" });
  const response = await page.request.get("/api/beneficiary/estates");
  const data = await response.json();
  const estate = data.estates.find((item: { membershipStatus: string }) => item.membershipStatus === "accepted");
  const submit = await page.request.post("/api/requests", {
    data: {
      estateId: estate.estateId,
      assetIds: estate.assignedAssets.map(({ id }: { id: string }) => id),
      reason: "medical_emergency",
      explanation: "Fictional supporting context for the design regression checks.",
    },
  });
  expect(submit.status()).toBe(201);
  return String((await submit.json()).request.id);
}

async function approve(page: Page, requestId: string, accountKey: string) {
  await demo(page, "switch_user", { accountKey });
  const response = await page.request.post(`/api/requests/${requestId}/vote`, {
    data: { decision: "approve", comment: "Fictional approval for the design regression checks." },
  });
  expect(response.status()).toBe(200);
}

async function assetAndCard(page: Page) {
  const assets = await (await page.request.get("/api/vault/assets")).json();
  const card = await (await page.request.get("/api/emergency-card")).json();
  return { asset: `/dashboard/vault/${assets.assets[0].id}`, card: new URL(card.publicUrl).pathname };
}

for (const theme of themes) {
  test(`route accessibility in ${theme}`, async ({ page, context }, info) => {
    test.setTimeout(180000);
    await context.addCookies([{ name: "de-theme", value: theme, url: origin }]);
    await page.setViewportSize({ width: 360, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const findings: Array<{ route: string; impact: string | null | undefined; id: string; targets: unknown[] }> = [];
    let checked = 0;

    async function scan(route: string, label = route, status = 200) {
      await openPage(page, route, status);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      checked++;
      for (const item of results.violations) {
        findings.push({ route: label, impact: item.impact, id: item.id, targets: item.nodes.map((node) => node.target) });
      }
    }

    for (const route of publicRoutes) await scan(route);
    await scan("/demo-estate", "/demo-estate local fallback", 404);
    await scan("/unavailable-estate-page", "Not found", 404);
    await demo(page, "reset");
    for (const route of ownerRoutes) await scan(route);
    const dynamic = await assetAndCard(page);
    await scan(dynamic.asset, "/dashboard/vault/[assetId]");
    await scan(dynamic.card, "/emergency-card/[token]");
    await demo(page, "simulate_missed_checkin");
    await prepareRequest(page);
    await scan("/beneficiary");
    await demo(page, "switch_user", { accountKey: "verifier1" });
    await scan("/verifier");
    await demo(page, "switch_user", { accountKey: "admin" });
    await scan("/admin");

    await info.attach("axe-results", { contentType: "application/json", body: JSON.stringify({ theme, checked, findings }, null, 2) });
    expect(findings.filter(({ impact }) => impact === "serious" || impact === "critical")).toEqual([]);
  });

  test(`key visual states in ${theme}`, async ({ page, context }) => {
    test.setTimeout(180000);
    await context.addCookies([{ name: "de-theme", value: theme, url: origin }]);
    await page.emulateMedia({ reducedMotion: "reduce" });

    async function record(name: string) {
      for (const width of [360, 375, 768, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} at ${width}px`).toBeLessThanOrEqual(width);
        if (width === 375 || width === 1440 || width === 1920) continue;
        await expect(page).toHaveScreenshot(`${name}-${theme}-${width}.png`, {
          animations: "disabled", fullPage: false, maxDiffPixelRatio: 0.02,
          mask: [page.locator("time"), page.locator(".tabular-nums"), page.locator("[aria-label^='Notifications,'] > span")],
        });
      }
    }

    await openPage(page, "/"); await record("landing");
    await openPage(page, "/login"); await record("login");
    await demo(page, "reset");
    await openPage(page, "/dashboard"); await record("dashboard-active");
    await openPage(page, "/dashboard/vault");
    await expect(page.getByRole("searchbox", { name: "Search assets" })).toBeVisible();
    await record("vault");
    const dynamic = await assetAndCard(page);
    await openPage(page, dynamic.card); await record("emergency-card");
    await demo(page, "simulate_missed_checkin");
    await page.route("**/api/dashboard/overview", async (route) => {
      const response = await route.fetch();
      const overview = await response.json();
      if (overview.checkinSettings) overview.checkinSettings.grace_expires_at = null;
      await route.fulfill({ response, json: overview });
    }, { times: 1 });
    await openPage(page, "/dashboard"); await record("dashboard-missed");
    await openPage(page, "/dashboard"); await record("dashboard-grace");
    const requestId = await prepareRequest(page);
    await openPage(page, "/beneficiary"); await record("beneficiary");
    await demo(page, "switch_user", { accountKey: "owner" });
    await openPage(page, "/dashboard"); await record("dashboard-verification");
    await openPage(page, "/dashboard/requests");
    await expect(page.getByText("awaiting verification", { exact: true })).toBeVisible();
    await record("request-detail");
    await demo(page, "switch_user", { accountKey: "verifier1" });
    await openPage(page, "/verifier"); await record("verifier");
    await approve(page, requestId, "verifier1");
    await approve(page, requestId, "verifier2");
    await demo(page, "switch_user", { accountKey: "owner" });
    await openPage(page, "/dashboard"); await record("dashboard-waiting");
    await demo(page, "simulate_waiting_period_release", { requestId });
    await openPage(page, "/dashboard"); await record("dashboard-released");
  });
}
