import { expect, test } from "@playwright/test";

test("design system controls accept keyboard input and return focus after overlays", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto("/dev/ui");
  await expect(page.getByRole("heading", { name: "DigitalEstate design system" })).toBeVisible();

  const combo = page.getByRole("combobox", { name: "Search categories" });
  await combo.click();
  await expect(combo).toHaveAttribute("aria-expanded", "true");
  await combo.fill("household");
  await expect(page.getByRole("listbox", { name: "Matching options" }).getByRole("option")).toHaveCount(1);
  await combo.press("ArrowDown");
  await expect(page.getByRole("option", { name: "Household records" })).toBeVisible();
  await combo.press("Enter");
  await expect(combo).toHaveValue("Household records");
  await expect(combo).toBeFocused();

  const select = page.getByRole("combobox", { name: "Asset category" });
  await select.focus();
  await select.press("Enter");
  await expect(page.getByRole("option", { name: "Family letter" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: "Insurance policy" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(select).toHaveText("Insurance policy");
  await expect(select).toBeFocused();

  const otp = page.getByRole("textbox", { name: "Verification code" });
  await otp.focus();
  await otp.evaluate((input) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text", "123 456");
    input.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  });
  await expect(otp).toHaveValue("123456");

  const confirm = page.getByRole("button", { name: "Open confirmation" });
  await confirm.focus();
  await confirm.press("Enter");
  const alert = page.getByRole("alertdialog");
  await expect(alert).toHaveAccessibleName("Revoke access for Mira?");
  await expect(alert.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(alert).toHaveCount(0);
  await expect(confirm).toBeFocused();

  const sheet = page.getByRole("button", { name: "Open sheet" });
  await sheet.click();
  await expect(page.getByRole("dialog", { name: "Asset details" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
