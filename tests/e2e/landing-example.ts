import { expect, type Page } from "@playwright/test";

export async function releaseExample(page: Page) {
  const preview = page.locator("#access-preview");
  const next = preview.getByRole("button", { name: "Next access stage", exact: true });
  await expect(preview).toContainText("1 / 3 · Sealed");
  await next.click();
  await expect(preview).toContainText("2 / 3 · Waiting");
  await next.click();
  await expect(preview).toContainText("3 / 3 · Released");
  await expect(preview).toContainText("Your other files stay private.");
}
