import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { resetLocalDbConnectionForTests } from "@/lib/db/local-db";
import {
  completePasswordReset,
  loginWithPassword,
  registerUser,
  requestPasswordReset,
} from "@/lib/services/auth";

let tempDir = "";

beforeAll(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
  vi.stubEnv("EMAIL_PROVIDER", "");
  vi.stubEnv("ENABLE_LOCAL_EMAIL_PREVIEWS", "true");
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "digitalestate-auth-recovery-"));
  process.env.DIGITALESTATE_DB_PATH = path.join(tempDir, "test.db");
  process.env.DIGITALESTATE_STORAGE_PATH = path.join(tempDir, "storage");
  process.env.VAULT_ENCRYPTION_KEY =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  process.env.AUTH_SESSION_SECRET =
    "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
  resetLocalDbConnectionForTests();
});

afterAll(() => {
  vi.unstubAllEnvs();
  resetLocalDbConnectionForTests();
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe("Local password recovery", () => {
  it("allows a local user to reset their password using the development email preview", async () => {
    await registerUser({
      fullName: "Local Recovery User",
      email: "recovery@example.test",
      password: "OriginalPass123",
    });

    const result = await requestPasswordReset("recovery@example.test");
    expect(result.resetUrlPreview).toBeDefined();
    const token = new URL(result.resetUrlPreview!).searchParams.get("token");
    expect(token).toBeTruthy();

    expect(await completePasswordReset(token!, "UpdatedPass123")).toBe(true);
    const login = await loginWithPassword({
      email: "recovery@example.test",
      password: "UpdatedPass123",
    });
    expect(login.status).toBe("authenticated");
  });

  it("does not return local reset links unless the development preview is enabled", async () => {
    vi.stubEnv("ENABLE_LOCAL_EMAIL_PREVIEWS", "false");
    await registerUser({
      fullName: "Private Recovery User",
      email: "private-recovery@example.test",
      password: "OriginalPass123",
    });

    const result = await requestPasswordReset("private-recovery@example.test");
    expect(result.resetUrlPreview).toBeUndefined();
  });
});
