import { afterEach, expect, it, vi } from "vitest";
import { getLocalDb, resetLocalDbConnectionForTests } from "@/lib/db/local-db";
import { localRepo } from "@/lib/db/repository";
import { registerUser } from "@/lib/services/auth";
import { runCheckinSweep } from "@/lib/services/checkin-scheduler";
import { GET, POST } from "@/app/api/cron/checkins/route";

afterEach(() => {
  resetLocalDbConnectionForTests();
  vi.unstubAllEnvs();
});

it("rejects absent configuration and incorrect cron credentials", async () => {
  const req = new Request("https://example.test/api/cron/checkins", {
    headers: { Authorization: "Bearer wrong" },
  });
  vi.stubEnv("CRON_SECRET", "");
  expect((await GET(req)).status).toBe(503);
  vi.stubEnv("CRON_SECRET", "right");
  expect((await POST(req)).status).toBe(401);
});

it("claims each deadline once, keeps the due date and never grants access", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("DIGITALESTATE_DB_PATH", ":memory:");
  vi.stubEnv("VAULT_ENCRYPTION_KEY", "0123456789abcdef".repeat(4));
  vi.stubEnv("AUTH_SESSION_SECRET", "abcdef0123456789".repeat(4));
  const { profile } = await registerUser({
    fullName: "Test Owner", email: "sweep@test.local", password: "Password1234",
  });
  const db = getLocalDb();
  const row = db.prepare("SELECT estate_id FROM checkin_settings").get()!;
  const read = () => localRepo.getCheckinSettingsByEstate(String(row.estate_id));
  const initial = (await read())!;
  const due = Date.parse(initial.next_checkin_due_at);
  const day = 86400000;
  const twice = (at: number) => Promise.all([runCheckinSweep(new Date(at)), runCheckinSweep(new Date(at))]);
  const count = async () => (await localRepo.listNotificationsByUser(profile.id)).length;
  const before = await count();
  await twice(due - 3 * day);
  await twice(due - day);
  expect(await count()).toBe(before + 2);
  await twice(due);
  expect(await read()).toMatchObject({ status: "overdue", next_checkin_due_at: initial.next_checkin_due_at });
  expect(await count()).toBe(before + 3);
  await twice(due + day);
  expect(await count()).toBe(before + 4);
  await twice(due + initial.grace_period_days * day);
  expect((await read())?.status).toBe("verification_triggered");
  expect((await localRepo.getEstateById(initial.estate_id))?.status).toBe("verification_required");
  expect(db.prepare("SELECT * FROM access_grants").all()).toHaveLength(0);
});

it("requires cron authentication configuration at production startup", async () => {
  const { register } = await import("@/instrumentation");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CRON_SECRET", " ");
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  await expect(register()).rejects.toThrow(/CRON_SECRET/);
});
