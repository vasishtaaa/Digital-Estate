import { expect, test } from "@playwright/test";
import path from "node:path";

interface AxeViolation {
  id: string;
  impact: string | null;
  nodes: Array<{ target: string[]; failureSummary: string | null }>;
}

declare global {
  interface Window {
    axe: {
      run: (
        root: Document,
        options: { runOnly: { type: "tag"; values: string[] } }
      ) => Promise<{ violations: AxeViolation[] }>;
    };
  }
}

async function checkAccessibility(page: import("@playwright/test").Page) {
  await page.addScriptTag({
    path: path.join(process.cwd(), "node_modules", "axe-core", "axe.min.js"),
  });
  return page.evaluate(async () => {
    const { violations } = await window.axe.run(document, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
      },
    });
    return violations.map(({ id, impact, nodes }) => ({
      id,
      impact,
      nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    }));
  });
}

test("public and account pages have no axe WCAG A/AA violations", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });

  async function scanPublicPage() {
    // Navigation can finish while Next.js is still showing the streamed route loader.
    const main = page.getByRole("main");
    await expect(main).toBeVisible();
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
    return checkAccessibility(page);
  }

  for (const route of ["/", "/login", "/register"]) {
    await page.goto(route);
    let violations = await scanPublicPage();
    expect(violations, `${route}: ${JSON.stringify(violations, null, 2)}`).toEqual([]);

    await page.evaluate(() => localStorage.setItem("de-theme", "light"));
    await page.reload();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    violations = await scanPublicPage();
    expect(violations, `${route} (light): ${JSON.stringify(violations, null, 2)}`).toEqual([]);
    await page.evaluate(() => localStorage.setItem("de-theme", "dark"));
  }
});

test("information and password recovery pages translate and pass axe checks", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });

  for (const route of [
    "/about",
    "/how-it-works",
    "/security",
    "/forgot-password",
    "/reset-password?token=accessibility-test-token",
  ]) {
    await page.goto(route);
    const heading = page.getByRole("heading", { level: 1 }).first();
    const englishHeading = await heading.innerText();
    const preferences = page.getByRole("button", { name: "Language and easy mode" });
    if (await preferences.isVisible()) await preferences.click();
    const language = page.locator("select:visible").first();
    const englishViolations = await checkAccessibility(page);
    expect(
      englishViolations,
      `${route} (en): ${JSON.stringify(englishViolations, null, 2)}`
    ).toEqual([]);

    for (const locale of ["te", "hi"]) {
      await language.selectOption(locale);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(heading).not.toHaveText(englishHeading);
      const violations = await checkAccessibility(page);
      expect(violations, `${route} (${locale}): ${JSON.stringify(violations, null, 2)}`).toEqual([]);
    }

    await language.selectOption("en");
  }
});

test("beneficiary and verifier portals have no axe WCAG A/AA violations", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Reset Demo Data" }).click();
  await expect(page.getByText("eleanor.vance@demo.digitalestate.local").first()).toBeVisible();
  await page.getByRole("button", { name: /Enter Portal/i }).nth(1).click();
  await page.waitForURL("**/beneficiary");
  await expect(page.getByRole("heading", { name: "Beneficiary Portal" })).toBeVisible();
  await page.getByRole("tab", { name: "Request access" }).click();
  await expect(page.getByRole("heading", { name: "Submit Emergency Access Request" })).toBeVisible();
  const next = page.getByRole("button", { name: "Continue", exact: true });
  await next.click();
  await page.getByLabel("Supporting explanation").fill("Emergency hospitalization requires access to the assigned policy.");
  await next.click();
  await next.click();
  await page.getByRole("button", { name: "Submit Emergency Request" }).click();
  await expect(page.getByRole("heading", { name: "My emergency requests" })).toBeVisible();
  let violations = await checkAccessibility(page);
  expect(violations, `beneficiary: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  await page.getByRole("button", { name: "Language and easy mode" }).click();
  await page.getByRole("combobox", { name: "Language" }).selectOption("te");
  await expect(page.getByRole("heading", { name: "లబ్ధిదారుల పోర్టల్" })).toBeVisible();
  violations = await checkAccessibility(page);
  expect(violations, `Telugu beneficiary: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  await page.getByRole("dialog").locator("select").selectOption("hi");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  violations = await checkAccessibility(page);
  expect(violations, `Hindi beneficiary: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  await page.getByRole("dialog").locator("select").selectOption("en");

  await page.goto("/demo");
  await page.getByRole("button", { name: /Enter Portal/i }).nth(3).click();
  await page.waitForURL("**/verifier");
  await page.getByRole("button", { name: "Language and easy mode" }).click();
  await page.getByRole("combobox", { name: "Language" }).selectOption("te");
  await expect(page.getByRole("heading", { name: "నమ్మకమైన ధృవీకర్త" })).toBeVisible();
  violations = await checkAccessibility(page);
  expect(violations, `verifier: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  await page.getByRole("combobox", { name: "భాష" }).selectOption("hi");
  await expect(page.getByRole("heading", { name: "विश्वसनीय सत्यापक" })).toBeVisible();
  violations = await checkAccessibility(page);
  expect(violations, `Hindi verifier: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  await page.getByRole("dialog").locator("select").selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  violations = await checkAccessibility(page);
  expect(violations, `English verifier: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
});

test("owner dashboard and easy setup are accessible in both themes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Reset Demo Data" }).click();
  await expect(page.getByText("eleanor.vance@demo.digitalestate.local").first()).toBeVisible();
  await page.getByRole("button", { name: /Enter Portal/i }).first().click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();

  let violations = await checkAccessibility(page);
  expect(violations, `owner dashboard: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  const defaultFontSize = Number.parseFloat(
    await page.locator("body").evaluate((element) => getComputedStyle(element).fontSize)
  );
  await page.getByRole("button", { name: "Language and easy mode" }).click();
  const easyMode = page.getByRole("checkbox", { name: "Easy mode" });
  await easyMode.focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Set up your vault, one step at a time" })).toBeVisible();
  const easyModeFontSize = Number.parseFloat(
    await page.locator("body").evaluate((element) => getComputedStyle(element).fontSize)
  );
  expect(easyModeFontSize).toBeGreaterThan(defaultFontSize);
  const nextStep = page.getByRole("button", { name: "Next step" });
  expect(
    Number.parseFloat(await nextStep.evaluate((element) => getComputedStyle(element).minHeight))
  ).toBeGreaterThanOrEqual(44);
  violations = await checkAccessibility(page);
  expect(violations, `easy setup: ${JSON.stringify(violations, null, 2)}`).toEqual([]);

  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  violations = await checkAccessibility(page);
  expect(violations, `dark easy setup: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
});

test("invitation and delegated screens translate and the admin console passes axe", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Reset Demo Data" }).click();
  await expect(page.getByText("eleanor.vance@demo.digitalestate.local").first()).toBeVisible();
  await page.getByRole("button", { name: /Enter Portal/i }).first().click();
  await page.waitForURL("**/dashboard");

  for (const route of ["/invitations/accept", "/delegated/tasks"]) {
    await page.goto(route);
    const heading = page.getByRole("heading", { level: 1 }).first();
    const englishHeading = await heading.innerText();
    await page.getByRole("button", { name: "Language and easy mode" }).click();
    const language = page.getByRole("dialog").locator("select");
    const englishViolations = await checkAccessibility(page);
    expect(
      englishViolations,
      `${route} (en): ${JSON.stringify(englishViolations, null, 2)}`
    ).toEqual([]);

    for (const locale of ["te", "hi"]) {
      await language.selectOption(locale);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(heading).not.toHaveText(englishHeading);
      const violations = await checkAccessibility(page);
      expect(violations, `${route} (${locale}): ${JSON.stringify(violations, null, 2)}`).toEqual([]);
    }

    await language.selectOption("en");
  }
  const admin = await page.request.post("/api/demo", { data: { action: "switch_user", accountKey: "admin" } });
  expect(admin.ok()).toBeTruthy();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "System Administrator Console" })).toBeVisible();
  expect(await checkAccessibility(page)).toEqual([]);
});

test("language and easy-mode preferences update and persist", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: "Toggle navigation menu" }).click();
  await page.getByRole("combobox", { name: "Language" }).selectOption("te");
  await expect(page.locator("html")).toHaveAttribute("lang", "te");
  await expect(page.getByRole("heading", { name: /ముఖ్యమైనవాటిని కాపాడండి/ })).toBeVisible();
  await page.getByRole("checkbox", { name: "సులభ మోడ్" }).check();
  await expect(page.locator("html")).toHaveClass(/easy-mode/);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "te");
  await expect(page.locator("html")).toHaveClass(/easy-mode/);
});
