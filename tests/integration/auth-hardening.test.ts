import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resetRateLimitForTests } from "@/lib/security/rate-limit";
import { NextRequest } from "next/server";
import { scryptSync } from "node:crypto";
import * as request from "next/headers";
import { signSessionCookie, verifySessionCookie } from "@/lib/security/crypto";
import { getLocalDb, resetLocalDbConnectionForTests } from "@/lib/db/local-db";
import { localRepo } from "@/lib/db/repository";
import { computeTotpCode, buildTotpUri } from "@/lib/security/totp";
import * as auth from "@/lib/services/auth";
import * as http from "@/lib/api/http";
import * as config from "@/lib/config";
import * as supa from "@/lib/supabase/server";
import * as db from "@/lib/db/repository";
import { POST } from "@/app/api/auth/mfa/route";

vi.mock("next/headers", async (original) => ({ ...await original<typeof request>(), cookies: vi.fn() }));

const account = { email: "mfa@test.local", fullName: "Test Account", password: "LongPassword123" };
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("DIGITALESTATE_DB_PATH", ":memory:");
  vi.stubEnv("EMAIL_PROVIDER", "");
});
afterEach(() => {
  resetRateLimitForTests();
  vi.restoreAllMocks();
  vi.useRealTimers();
  resetLocalDbConnectionForTests();
  vi.unstubAllEnvs();
});
async function enroll() {
  const { profile } = await auth.registerUser(account);
  const { secret } = await auth.beginTotpEnrollment(profile);
  const code = computeTotpCode(secret);
  expect(await auth.confirmTotpEnrollment(profile, code)).toBe(true);
  return { user: (await localRepo.getProfileById(profile.id))!, code, secret };
}

it("does not replace active enrollment or accept a replay", async () => {
  const { user, code, secret } = await enroll();
  await expect(auth.beginTotpEnrollment(user)).rejects.toThrow(/enabled/);
  await expect(auth.loginWithPassword({ ...account, totpCode: code })).rejects.toThrow();
  expect(buildTotpUri(user.email, secret)).toContain("DigitalEstate:mfa%40test.local");
});
it("denies disable without fresh factors", async () => {
  const { user } = await enroll();
  vi.spyOn(http, "requireApiAuth").mockResolvedValue({ user, sessionId: "test" });
  const res = await POST(new NextRequest("https://estate.test/api/auth/mfa", {
    method: "POST", body: JSON.stringify({ action: "disable" }),
  }));
  expect(res.status).toBe(403);
  expect((await localRepo.getProfileById(user.id))?.mfa_enabled).toBe(true);
});
it("limits repeated invalid codes without setting a global account lock", async () => {
  const { user } = await enroll();
  for (let n = 0; n < 6; n++) {
    await expect(auth.loginWithPassword({ ...account, totpCode: "wrong" })).rejects.toThrow();
  }
  const fresh = await localRepo.getProfileById(user.id);
  expect(fresh?.locked_until).toBeNull();
  expect(fresh?.failed_login_attempts).toBe(5);
});
it("signs out a Supabase password-only session when MFA is enabled", async () => {
  const { user } = await enroll();
  const signOut = vi.fn().mockResolvedValue({ error: null });
  vi.spyOn(config, "isSupabaseConfigured").mockReturnValue(true);
  vi.spyOn(db, "getDbRepo").mockReturnValue(localRepo);
  vi.spyOn(supa, "createSupabaseServerClient").mockResolvedValue({
    auth: { signOut, signInWithPassword: async () => ({ data: { user: { id: user.id, app_metadata: {} } } }) },
  } as unknown as Awaited<ReturnType<typeof supa.createSupabaseServerClient>>);
  expect(await auth.loginWithPassword(account)).toEqual({ status: "mfa_required" });
  expect(signOut).toHaveBeenCalledOnce();
});

it("consumes only one concurrent code and requires a new step for disabling", async () => {
  const { user, secret } = await enroll();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.now() + 30000);
  const code = computeTotpCode(secret);
  const login = () => auth.loginWithPassword({ ...account, totpCode: code });
  const attempts = await Promise.allSettled([login(), login()]);
  expect(attempts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const current = (await localRepo.getProfileById(user.id))!;
  expect(await auth.disableMfa(current, "current", account.password, code)).toBe(false);
  vi.setSystemTime(Date.now() + 30000);
  expect(await auth.disableMfa(current, "current", account.password, computeTotpCode(secret))).toBe(true);
  expect((await localRepo.getProfileById(user.id))?.mfa_enabled).toBe(false);
});

it("uses the same public failure for unknown, suspended and locked accounts", async () => {
  const { profile } = await auth.registerUser(account);
  for (const account_status of ["suspended", "locked"] as const) {
    await localRepo.updateProfile(profile.id, { account_status });
    await expect(auth.loginWithPassword(account)).rejects.toThrow(/^Invalid email or password\.$/);
  }
  await expect(auth.loginWithPassword({ ...account, email: "unknown@test.local" })).rejects.toThrow(/^Invalid email or password\.$/);
});

it("upgrades a legacy password after successful login and enforces cookie binding and idle expiry", async () => {
  const { profile } = await auth.registerUser(account);
  const salt = "original-salt";
  const legacy = scryptSync(account.password, salt, 64).toString("hex");
  await localRepo.updateLocalCredentials(profile.id, { password_hash: legacy, password_salt: salt });
  let cookie = "";
  vi.spyOn(request, "cookies").mockResolvedValue({
    get: () => ({ value: cookie }),
    set: (_name: string, value: string) => { cookie = value; },
  } as unknown as Awaited<ReturnType<typeof request.cookies>>);
  await expect(auth.loginWithPassword({ ...account, password: "incorrect" })).rejects.toThrow();
  expect((await localRepo.getLocalCredentials(profile.id))?.password_hash).toBe(legacy);
  await auth.loginWithPassword(account);
  expect((await localRepo.getLocalCredentials(profile.id))?.password_hash).toMatch(/^scrypt\$65536\$8\$2\$/);
  const valid = cookie;
  const payload = verifySessionCookie(valid)!;
  expect((await auth.getCurrentSession())?.sessionId).toBe(payload.sid);
  cookie = signSessionCookie({ ...payload, tok: "unrelated-token" });
  expect(await auth.getCurrentSession()).toBeNull();
  cookie = valid;
  getLocalDb().prepare("UPDATE local_sessions SET last_seen_at=? WHERE id=?")
    .run(new Date(Date.now() - 86400001).toISOString(), payload.sid);
  expect(await auth.getCurrentSession()).toBeNull();
});

it("removes only the new hosted identity when database registration conflicts", async () => {
  const id = crypto.randomUUID();
  const deleteUser = vi.fn().mockResolvedValue({ error: null });
  const conflict = { code: "23505", message: "private constraint detail" };
  vi.spyOn(config, "isSupabaseConfigured").mockReturnValue(true);
  vi.spyOn(db, "getDbRepo").mockReturnValue(localRepo);
  vi.spyOn(localRepo, "createProfile").mockRejectedValue(conflict);
  vi.spyOn(supa, "createSupabaseAdminClient").mockReturnValue({
    auth: { admin: { createUser: async () => ({ data: { user: { id } }, error: null }), deleteUser } },
    rpc: async () => ({ data: null, error: conflict }),
  } as unknown as ReturnType<typeof supa.createSupabaseAdminClient>);
  await expect(auth.registerUser(account)).rejects.toMatchObject({ status: 409 });
  expect(deleteUser).toHaveBeenCalledExactlyOnceWith(id);
});

it.each([null, { code: "over_email_send_rate_limit", status: 429 }])(
  "requests confirmation after hosted provisioning and keeps the account on delivery failure (%j)",
  async error => {
    const id = crypto.randomUUID();
    const resend = vi.fn().mockResolvedValue({ error });
    const deleteUser = vi.fn();
    vi.spyOn(config, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(config, "getAppUrl").mockReturnValue("https://estate.test");
    vi.spyOn(db, "getDbRepo").mockReturnValue(localRepo);
    vi.spyOn(localRepo, "getProfileById").mockResolvedValue({ id, email: account.email } as NonNullable<Awaited<ReturnType<typeof localRepo.getProfileById>>>);
    vi.spyOn(localRepo, "appendAuditLog").mockResolvedValue(undefined);
    vi.spyOn(supa, "createSupabaseAdminClient").mockReturnValue({
      auth: { admin: { createUser: async () => ({ data: { user: { id } }, error: null }), deleteUser } },
      rpc: async () => ({ data: crypto.randomUUID(), error: null }),
    } as unknown as ReturnType<typeof supa.createSupabaseAdminClient>);
    vi.spyOn(supa, "createSupabaseServerClient").mockResolvedValue({
      auth: { resend },
    } as unknown as Awaited<ReturnType<typeof supa.createSupabaseServerClient>>);
    const result = await auth.registerUser(account);
    expect(resend).toHaveBeenCalledWith({
      type: "signup", email: account.email, options: { emailRedirectTo: "https://estate.test/login" },
    });
    expect(result.confirmation).toBe(error ? "limited" : "requested");
    expect(deleteUser).not.toHaveBeenCalled();
  }
);

it("offers confirmation recovery only for an unconfirmed login", async () => {
  const { POST } = await import("@/app/api/auth/login/route");
  vi.spyOn(config, "isSupabaseConfigured").mockReturnValue(true);
  vi.spyOn(db, "getDbRepo").mockReturnValue(localRepo);
  vi.spyOn(localRepo, "appendAuditLog").mockResolvedValue(undefined);
  const signInWithPassword = vi.fn()
    .mockResolvedValueOnce({ error: { code: "email_not_confirmed" } })
    .mockResolvedValueOnce({ error: { code: "invalid_credentials" } });
  vi.spyOn(supa, "createSupabaseServerClient").mockResolvedValue({
    auth: { signInWithPassword },
  } as unknown as Awaited<ReturnType<typeof supa.createSupabaseServerClient>>);
  const login = () => POST(new NextRequest("https://estate.test/api/auth/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: account.email, password: account.password }),
  }));
  const first = await login();
  expect(first.status).toBe(403);
  expect(await first.json()).toMatchObject({ confirmationRequired: true });
  const second = await login();
  expect(second.status).toBe(401);
  expect(await second.json()).not.toHaveProperty("confirmationRequired");
});

it("limits confirmation retries per normalized email", async () => {
  const { POST } = await import("@/app/api/auth/resend-confirmation/route");
  vi.spyOn(config, "isSupabaseConfigured").mockReturnValue(true);
  const resend = vi.fn().mockResolvedValue({ error: null });
  vi.spyOn(supa, "createSupabaseServerClient").mockResolvedValue({
    auth: { resend },
  } as unknown as Awaited<ReturnType<typeof supa.createSupabaseServerClient>>);
  const retry = (email: string) => POST(new NextRequest("https://estate.test/api/auth/resend-confirmation", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }),
  }));
  for (let i = 0; i < 3; i++) expect((await retry(account.email)).status).toBe(202);
  expect((await retry(account.email.toUpperCase())).status).toBe(429);
  expect(resend).toHaveBeenCalledTimes(3);
});

it("opens the email confirmation page without consuming the token and permits one POST", async () => {
  const { profile, verificationUrlPreview } = await auth.registerUser(account);
  const url = new URL(verificationUrlPreview!, "https://estate.test");
  const { GET, POST } = await import("@/app/api/auth/verify-email/route");
  const res = await GET(new NextRequest(url));
  expect(res.status).toBe(200);
  expect(await res.text()).toContain('method="post"');
  expect((await localRepo.getProfileById(profile.id))?.email_verified).toBe(false);
  const token = url.searchParams.get("token")!;
  const confirm = () => POST(new NextRequest(url, { method: "POST", body: JSON.stringify({ token }),
    headers: { "content-type": "application/json" } }));
  expect((await Promise.all([confirm(), confirm()])).map(r => r.status).sort()).toEqual([200, 400]);
});

it("expires local email confirmation after 24 hours", async () => {
  const { verificationUrlPreview } = await auth.registerUser(account);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.now() + 86400001);
  expect(await auth.verifyEmailToken(new URL(verificationUrlPreview!, "https://estate.test").searchParams.get("token")!)).toBe(false);
});
