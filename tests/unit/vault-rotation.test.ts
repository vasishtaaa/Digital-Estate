import { randomBytes } from "node:crypto";
import { expect, it, vi } from "vitest";
import { encryptBuffer } from "@/lib/security/crypto";
import { rotateKeys, verifyRecovery } from "@/scripts/rotate-keys";

const fixture = vi.hoisted(() => ({
  rows: [] as Record<string, string>[],
  load: vi.fn(),
  write: vi.fn(),
}));
vi.mock("@/lib/config", () => ({ isSupabaseConfigured: () => false }));
vi.mock("node:sqlite", () => ({
  DatabaseSync: class {
    close() {}
    prepare = (sql: string) => ({
      all: (cursor: string) => !cursor && sql.includes("FROM asset_files ") ? fixture.rows : [],
      run: fixture.write,
    });
  },
}));
vi.mock("@/lib/db/local-db", async () => ({
  resolveSqliteDbPath: () => "mock",
  getLocalDb: () => new sqlite.DatabaseSync("mock"),
}));
import * as sqlite from "node:sqlite";
vi.mock("@/lib/storage/private-storage", () => ({
  getEncryptedBlob: fixture.load, putEncryptedBlob: fixture.write,
}));
vi.mock("@/lib/supabase/server", () => ({}));

it("detects a wrong key under an unchanged file ID before writes and recovers with the original", async () => {
  try {
    for (const name of ["VAULT_REQUIRE_SEALED", "VAULT_GENERATION", "VAULT_MLKEM_PRIVATE_KEY",
      "VAULT_SEALED_RING", "VAULT_ENCRYPTION_KEY"]) vi.stubEnv(name, undefined);
    const original = JSON.stringify({ current: randomBytes(32).toString("hex") });
    vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "current");
    vi.stubEnv("VAULT_ENCRYPTION_KEYS", original);
    await expect(verifyRecovery()).rejects.toThrow(/no encrypted records/);
    const file = encryptBuffer(Buffer.from("recover me"), "vault:e:a", "r");
    fixture.rows.push({ id: "r", estate_id: "e", asset_id: "a", storage_bucket: "test",
      storage_path: "fixture", encryption_iv: file.iv, encryption_auth_tag: file.authTag,
      encryption_key_id: file.keyId });
    fixture.load.mockResolvedValue(file.ciphertext);
    vi.stubEnv("VAULT_ENCRYPTION_KEYS", JSON.stringify({ current: randomBytes(32).toString("hex") }));
    await expect(rotateKeys()).rejects.toThrow();
    vi.stubEnv("VAULT_ENCRYPTION_KEYS", original);
    await verifyRecovery();
    expect(await rotateKeys()).toBe(0);
    expect(fixture.load).toHaveBeenCalledTimes(3);
    expect(fixture.write).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
