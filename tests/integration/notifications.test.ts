import { afterEach, beforeEach, expect, it, vi } from "vitest";
import nodemailer from "nodemailer";
import { registerUser, requestPasswordReset } from "@/lib/services/auth";
import { localRepo } from "@/lib/db/repository";
import { resetLocalDbConnectionForTests } from "@/lib/db/local-db";
import { dispatchNotification, retryCriticalNotifications, safeDispatch } from "@/lib/services/notifications";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://estate.test");
  vi.stubEnv("DIGITALESTATE_DB_PATH", ":memory:");
  vi.stubEnv("EMAIL_PROVIDER", "resend");
  vi.stubEnv("RESEND_API_KEY", "test-only");
});
afterEach(() => {
  resetLocalDbConnectionForTests();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
const account = { email: "mail@test.local", fullName: "Email Test", password: "Password1234" };
it("rejects unsafe notification destinations before delivery or persistence", async () => {
  const send = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", send);
  const persist = vi.spyOn(localRepo, "createNotification");
  const base = { userId: "user", userEmail: account.email, type: "missed_checkin" as const,
    title: "Check in", message: "Check in" };
  for (const actionUrl of ["https://outside.example", "//outside.example", "/\\outside.example", "/..//outside.example", "/%2foutside.example"]) {
    await expect(dispatchNotification({ ...base, actionUrl })).rejects.toThrow(/relative/i);
  }
  expect(send).not.toHaveBeenCalled();
  expect(persist).not.toHaveBeenCalled();
  persist.mockResolvedValue({} as Awaited<ReturnType<typeof localRepo.createNotification>>);
  await dispatchNotification({ ...base, actionUrl: "/dashboard/checkins?view=upcoming" });
  expect(send.mock.calls[0][1].body).toContain("https://estate.test/dashboard/checkins?view=upcoming");
  expect(persist).toHaveBeenCalledWith(expect.objectContaining({ action_url: "/dashboard/checkins?view=upcoming" }));
});
it("delivers absolute links without storing secrets", async () => {
  const send = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", send);
  const { profile } = await registerUser(account);
  await requestPasswordReset(account.email);
  const rows = await localRepo.listNotificationsByUser(profile.id);
  expect(rows.map(row => row.type).sort()).toEqual(["email_verification", "password_reset"]);
  expect(JSON.stringify(rows)).not.toContain("token=");
  expect(rows.every((r) => r.email_preview === "[link redacted]" && !r.action_url)).toBe(true);
  expect(send.mock.calls[0][1].body).toContain("https://estate.test/api/auth/verify-email?token=");
  expect(send.mock.calls[1][1].body).toContain("https://estate.test/reset-password?token=");
});
it("records a failed critical delivery and retries it once", async () => {
  const send = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", send);
  const { profile } = await registerUser(account);
  send.mockResolvedValueOnce({ ok: false });
  const item = await dispatchNotification({ userId: profile.id, userEmail: profile.email,
    type: "missed_checkin", title: "Check in", message: "Please check in" });
  expect(item.delivery_channel).toBe("email_failed");
  await Promise.all([retryCriticalNotifications(), retryCriticalNotifications()]);
  expect(send).toHaveBeenCalledTimes(3);
  expect((await localRepo.listNotificationsByUser(profile.id)).find((n) => n.id === item.id)?.delivery_channel).toBe("email_provider");
});
it("sends via SMTP transport and isolates notification storage errors", async () => {
  vi.stubEnv("EMAIL_PROVIDER", "smtp");
  for (const key of ["SMTP_HOST","SMTP_USER","SMTP_PASS"]) vi.stubEnv(key, "fixture");
  const transport = nodemailer.createTransport({ jsonTransport: true });
  const send = vi.spyOn(transport, "sendMail");
  vi.spyOn(nodemailer, "createTransport").mockReturnValue(transport);
  const { profile } = await registerUser(account);
  expect(send).toHaveBeenCalledOnce();
  vi.spyOn(localRepo, "createNotification").mockRejectedValueOnce(new Error("storage failure"));
  await expect(safeDispatch({ userId: profile.id, type: "permission_changed", title: "Update", message: "Updated" })).resolves.toBeNull();
});
