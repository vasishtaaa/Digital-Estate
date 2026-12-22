import { createHash, randomBytes } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { encryptBuffer } from "@/lib/security/crypto";
import { parseVaultRing } from "@/lib/security/env-validation";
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

beforeEach(() => {
  fixture.rows.length = 0;
  fixture.load.mockReset();
  fixture.write.mockReset();
});

function stubPlainKey(keyId = "current", hex = randomBytes(32).toString("hex")) {
  vi.stubEnv("VAULT_ENCRYPTION_KEY", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", keyId);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", JSON.stringify({ [keyId]: hex }));
  return hex;
}

it("detects a wrong key under an unchanged file ID before writes and recovers with the original", async () => {
  try {
    vi.stubEnv("VAULT_ENCRYPTION_KEY", undefined);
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

it("verifies file checksums, preserves legacy unbound SHA-256, and includes checksums in the digest", async () => {
  try {
    stubPlainKey();
    const plaintext = Buffer.from("recover checksum");
    const rawSha256 = createHash("sha256").update(plaintext).digest("hex");

    // Bound (r1:) records must match the HMAC checksum, not raw SHA-256 or a tampered value.
    const bound = encryptBuffer(plaintext, "vault:e:a", "r");
    fixture.rows.push({ id: "r", estate_id: "e", asset_id: "a", storage_bucket: "test",
      storage_path: "fixture", encryption_iv: bound.iv, encryption_auth_tag: bound.authTag,
      encryption_key_id: bound.keyId, sha256_checksum: bound.checksum });
    fixture.load.mockResolvedValue(bound.ciphertext);
    await verifyRecovery();

    fixture.rows[0].sha256_checksum = "0".repeat(64);
    await expect(verifyRecovery()).rejects.toThrow(/checksum mismatch/);
    await expect(rotateKeys()).rejects.toThrow(/checksum mismatch/);
    expect(fixture.write).not.toHaveBeenCalled();

    fixture.rows[0].sha256_checksum = rawSha256;
    await expect(verifyRecovery()).rejects.toThrow(/checksum mismatch/);

    // Pre-rotation unbound records accept either legacy raw SHA-256 or HMAC and hash sha256_checksum into the digest.
    const legacy = encryptBuffer(plaintext, "vault:e:a");
    fixture.rows[0] = { id: "r", estate_id: "e", asset_id: "a", storage_bucket: "test",
      storage_path: "fixture", encryption_iv: legacy.iv, encryption_auth_tag: legacy.authTag,
      encryption_key_id: legacy.keyId, sha256_checksum: rawSha256 };
    fixture.load.mockResolvedValue(legacy.ciphertext);
    const legacyInventory = await verifyRecovery();

    fixture.rows[0].sha256_checksum = legacy.checksum;
    const hmacInventory = await verifyRecovery();
    expect(hmacInventory.digest).not.toBe(legacyInventory.digest);

    fixture.rows[0].sha256_checksum = "";
    await expect(verifyRecovery()).rejects.toThrow(/checksum mismatch/);
    expect(fixture.write).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});

it("rejects empty audit logs when requireAudit is enabled", async () => {
  try {
    stubPlainKey();
    const file = encryptBuffer(Buffer.from("audit check"), "vault:e:a", "r");
    fixture.rows.push({ id: "r", estate_id: "e", asset_id: "a", storage_bucket: "test",
      storage_path: "fixture", encryption_iv: file.iv, encryption_auth_tag: file.authTag,
      encryption_key_id: file.keyId, sha256_checksum: file.checksum });
    fixture.load.mockResolvedValue(file.ciphertext);
    const inventory = await verifyRecovery();
    expect(inventory.signed).toBe(0);
    await expect(verifyRecovery(undefined, { requireAudit: true })).rejects.toThrow(/no signed audit records/);
    await expect(verifyRecovery(inventory.digest, { requireAudit: true })).rejects.toThrow(/no signed audit records/);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("validates AES-256-GCM key rings against duplicate, malformed, or missing IDs", () => {
  const a = randomBytes(32).toString("hex");
  const b = randomBytes(32).toString("hex");
  expect(parseVaultRing(JSON.stringify({ "id:1": a, b }), "id:1").size).toBe(2);
  for (const alias of ["active", "\\u0061ctive"]) {
    expect(() => parseVaultRing('{"active":"' + a + '","' + alias + '":"' + b + '"}', "active")).toThrow(/Duplicate/);
  }
  for (const id of ["a\0b", "\ud800"]) {
    expect(() => parseVaultRing(JSON.stringify({ [id]: a }), id)).toThrow(/entry/);
  }
  for (const raw of ["{", "[]", "null", "{}", '{"active":"invalid"}']) {
    expect(() => parseVaultRing(raw, "active")).toThrow(/ring/);
  }
});
