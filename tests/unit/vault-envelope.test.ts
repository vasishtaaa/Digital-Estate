import crypto from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { sealVaultRing, openVaultRing } from "@/lib/security/vault-envelope";
import { readVaultKeys } from "@/lib/security/env-validation";
import { auditSignature, decryptBuffer, encryptBuffer } from "@/lib/security/crypto";

function pair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ml-kem-768");
  return { publicKey, secret: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") };
}

const { publicKey, secret } = pair();
const ring = JSON.stringify({ old: crypto.randomBytes(32).toString("hex"), active: crypto.randomBytes(32).toString("hex") });
const sealed = sealVaultRing(ring, publicKey);
afterEach(() => vi.unstubAllEnvs());

it("preserves old records, signatures and new writes when switching to sealed keys", () => {
  vi.stubEnv("VAULT_ENCRYPTION_KEY", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", ring);
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "old");
  const plain = Buffer.from("family letter");
  const old = encryptBuffer(plain, "legacy", "a");
  const signature = auditSignature("event", "old");
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", undefined);
  vi.stubEnv("VAULT_SEALED_RING", sealed);
  vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", secret);
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "active");
  expect(auditSignature("event", "old")).toBe(signature);
  const fresh = encryptBuffer(plain, "legacy", "a");
  expect(fresh.keyId).toBe("active");
  for (const record of [old, fresh]) {
    expect(decryptBuffer(record.ciphertext, record.iv, record.authTag, "legacy", record.keyId, "a")).toEqual(plain);
  }
  vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", pair().secret);
  expect(readVaultKeys).toThrow(/authenticate/);
});

it("rejects ambiguous and partial configurations even in development", () => {
  vi.stubEnv("VAULT_SEALED_RING", sealed);
  vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", undefined);
  expect(readVaultKeys).toThrow(/both sealed/);
  vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", secret);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", ring);
  expect(readVaultKeys).toThrow(/remove plaintext/);
});

it("uses fresh encapsulations and authenticates all envelope fields", () => {
  expect(sealVaultRing(ring, publicKey)).not.toBe(sealed);
  expect(() => openVaultRing(sealed.replace("pq1", "pq2"), secret)).toThrow();
  for (const offset of [0, 1088, 1100, 1116]) {
    const bytes = Buffer.from(sealed.slice(7), "base64");
    bytes[offset] ^= 1;
    expect(() => openVaultRing("de-pq1:" + bytes.toString("base64"), secret)).toThrow(/authenticate/);
  }
});
