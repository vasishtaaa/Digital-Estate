import { afterEach, expect, it, vi } from "vitest";
import { localRepo } from "@/lib/db/repository";
import { resetLocalDbConnectionForTests } from "@/lib/db/local-db";
import { registerUser } from "@/lib/services/auth";

afterEach(() => {
  resetLocalDbConnectionForTests();
  vi.unstubAllEnvs();
});

it("paginates notifications with a stable tie breaker and a global unread count", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("DIGITALESTATE_DB_PATH", ":memory:");
  vi.stubEnv("EMAIL_PROVIDER", "");
  const { profile } = await registerUser({ email: "pages@test.local", fullName: "Test User", password: "Password1234" });
  await localRepo.markAllNotificationsRead(profile.id);
  vi.setSystemTime(new Date("2035-01-01T00:00:00Z"));
  try {
    for (const title of ["First", "Second", "Third"]) {
      await localRepo.createNotification({
        title, user_id: profile.id, estate_id: null, type: "suspicious_activity", message: "test",
        action_url: null, delivery_channel: "in_app", email_preview: null, email_subject: null,
      });
    }
    const first = await localRepo.listNotificationsByUser(profile.id, 2);
    expect(first).toHaveLength(2);
    const next = await localRepo.listNotificationsByUser(profile.id, 2, first[1]);
    expect(new Set([...first, next[0]].map(item => item.id)).size).toBe(3);
    expect(await localRepo.countUnreadNotifications(profile.id)).toBe(3);
  } finally {
    vi.useRealTimers();
  }
});
