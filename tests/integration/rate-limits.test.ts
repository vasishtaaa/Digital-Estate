import { afterEach, expect, it, vi } from "vitest";
import { getClientIp } from "@/lib/api/client-ip";
import { PersistentRateLimiter } from "@/lib/security/rate-limit";
import { resetLocalDbConnectionForTests } from "@/lib/db/local-db";

afterEach(() => { resetLocalDbConnectionForTests(); vi.unstubAllEnvs(); });
it("shares production limits between independent clients and resets expired windows", async () => {
  vi.stubEnv("DIGITALESTATE_DB_PATH", ":memory:");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  const a = new PersistentRateLimiter();
  const b = new PersistentRateLimiter();
  expect((await a.check("shared", 1, 60000)).allowed).toBe(true);
  expect((await b.check("shared", 1, 60000)).allowed).toBe(false);
  await a.cleanup(Date.now() + 2 * 86400000);
  expect((await b.check("shared", 1, 60000)).allowed).toBe(true);
});
it("ignores forged leading forwarded addresses", () => {
  vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
  for (const address of ["192.0.2.1", "192.0.2.2"]) {
    expect(getClientIp(new Headers({ "x-forwarded-for": address + ", 198.51.100.7" }))).toBe("198.51.100.7");
  }
});
