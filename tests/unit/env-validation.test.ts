import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { encryptBuffer, signSessionCookie } from "@/lib/security/crypto";
import { getAppUrl } from "@/lib/config";
import { assertSecurityConfig } from "@/lib/security/env-validation";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://estate.test");
  vi.stubEnv("EMAIL_PROVIDER", "resend");
  vi.stubEnv("RESEND_API_KEY", "test-provider-key");
  vi.stubEnv("CRON_SECRET", "acbd9876543210ef".repeat(4));
  vi.stubEnv("AUTH_SESSION_SECRET", "0123456789abcdef".repeat(4));
  vi.stubEnv("VAULT_ENCRYPTION_KEY", "fedcba9876543210".repeat(4));
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", undefined);
});
afterEach(() => vi.unstubAllEnvs());

it("allows configured production", () => expect(assertSecurityConfig).not.toThrow());

it("rejects production placeholders in the actual encryption and signing operations", () => {
  const encrypt = () => encryptBuffer(Buffer.from("fixture"), "verifier-test");
  const sign = () => signSessionCookie({ sid: "session", uid: "user", exp: Date.now() + 60000 });
  expect(encrypt().ciphertext.length).toBeGreaterThan(0);
  expect(sign()).toContain(".");
  vi.stubEnv("VAULT_ENCRYPTION_KEY", "replace-with-64-hex-characters-generated-via-crypto-randomBytes-32");
  vi.stubEnv("AUTH_SESSION_SECRET", "replace-with-random-64-hex-characters-for-hmac-signing");
  expect(encrypt).toThrow(/VAULT_ENCRYPTION_KEY/);
  expect(sign).toThrow(/AUTH_SESSION_SECRET/);
});
it.each([
  ["VAULT_ENCRYPTION_KEY", "replace-with-64-hex-characters-generated-via-crypto-randomBytes-32"],
  ["VAULT_ENCRYPTION_KEY", "a".repeat(64)],
  ["VAULT_ENCRYPTION_KEY", "not-hex!".repeat(8)],
  ["AUTH_SESSION_SECRET", "short"],
  ["AUTH_SESSION_SECRET", "change-me".repeat(6)],
  ["AUTH_SESSION_SECRET", "abcd".repeat(10)],
  ["NEXT_PUBLIC_APP_URL", "http://site.test"],
  ["CRON_SECRET", ""],
  ["RESEND_API_KEY", ""],
])("rejects insecure %s", (name, value) => {
  vi.stubEnv(name, value);
  expect(assertSecurityConfig).toThrow();
});
it("rejects absent keys for unknown environments even outside startup", () => {
  vi.stubEnv("NODE_ENV", "staging");
  vi.stubEnv("VAULT_ENCRYPTION_KEY", "");
  expect(() => encryptBuffer(Buffer.from("doc"), "file")).toThrow();
});

it("keeps demo switching off outside development and test", async () => {
  vi.stubEnv("NODE_ENV", "staging");
  vi.stubEnv("ENABLE_DEMO_MODE", "true");
  const { isDemoModeEnabled } = await import("@/lib/config");
  expect(isDemoModeEnabled()).toBe(false);
});

it("rejects placeholders at Next production server startup but permits building", async () => {
  const { default: configure } = await import("../../next.config");
  const { PHASE_PRODUCTION_SERVER, PHASE_PRODUCTION_BUILD } = await import("next/constants");
  vi.stubEnv("VAULT_ENCRYPTION_KEY", "replace-with-64-hex-characters-generated-via-crypto-randomBytes-32");
  expect(() => configure(PHASE_PRODUCTION_SERVER)).toThrow(/VAULT_ENCRYPTION_KEY/);
  expect(() => configure(PHASE_PRODUCTION_BUILD)).not.toThrow();
});

it("uses the Vercel production host and rejects loopback in production", () => {
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "estate-production.vercel.app");
  expect(getAppUrl()).toBe("https://estate-production.vercel.app");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://127.0.0.2");
  expect(getAppUrl).toThrow();
  expect(assertSecurityConfig).toThrow();
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
  expect(getAppUrl).toThrow();
});

it("starts unscheduled Vercel previews with the preview origin and required app secrets", () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_URL", "estate-preview.vercel.app");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
  vi.stubEnv("CRON_SECRET", "");
  expect(getAppUrl()).toBe("https://estate-preview.vercel.app");
  expect(assertSecurityConfig).not.toThrow();

  vi.stubEnv("CRON_SECRET", "weak");
  expect(assertSecurityConfig).toThrow(/CRON_SECRET/);
  vi.stubEnv("CRON_SECRET", "");
  vi.stubEnv("AUTH_SESSION_SECRET", "");
  expect(assertSecurityConfig).toThrow(/AUTH_SESSION_SECRET/);
});
