import crypto from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { sealVaultRing, openVaultRing, parseVaultRing, retainedKeys } from "@/lib/security/vault-envelope";
import * as checkpoint from "@/lib/security/vault-checkpoint";
import { approveFixture } from "../vault-fixture";
import { approvedVault } from "@/lib/security/vault-policy";
import { readVaultKeys } from "@/lib/security/env-validation";
import { auditSignature, decryptBuffer, encryptBuffer, packMfaSecret, unpackMfaSecret } from "@/lib/security/crypto";

function pair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ml-kem-768");
  return { publicKey, secret: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") };
}

const { publicKey, secret } = pair();
const ring = JSON.stringify({ old: crypto.randomBytes(32).toString("hex"), active: crypto.randomBytes(32).toString("hex") });
const sealed = sealVaultRing(ring, publicKey);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function requireSealedFixture() {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VAULT_REQUIRE_SEALED", "true");
  vi.stubEnv("VAULT_ENCRYPTION_KEY", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "active");
  vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", secret);
  vi.stubEnv("VAULT_SEALED_RING", sealed);
  approveFixture(publicKey, ring, "active");
}

it("fails closed with no release even when both production credentials are supplied", () => {
  expect(approvedVault()).toBeNull();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VAULT_ENCRYPTION_KEY", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", undefined);
  vi.stubEnv("VAULT_SEALED_RING", sealed);
  vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", secret);
  vi.stubEnv("VAULT_REQUIRE_SEALED", undefined);
  expect(readVaultKeys).toThrow(/explicit/);
  vi.stubEnv("VAULT_REQUIRE_SEALED", "true");
  expect(readVaultKeys).toThrow(/No approved/);
});

it("checks scope, active ID, generation and replacement envelopes even after warming the cache", () => {
  requireSealedFixture();
  expect(readVaultKeys().size).toBe(2);
  for (const [name, value] of [["VERCEL_ENV", "preview"], ["VAULT_GENERATION", "0"],
    ["VAULT_ENCRYPTION_KEY_ID", "old"], ["VAULT_SEALED_RING", sealVaultRing(ring, publicKey)]]) {
    const previous = process.env[name];
    vi.stubEnv(name, value);
    expect(readVaultKeys).toThrow();
    vi.stubEnv(name, previous);
    expect(readVaultKeys().size).toBe(2);
  }
  vi.stubEnv("VAULT_SEALED_RING", sealVaultRing(ring, publicKey));
  approveFixture(publicKey, ring, "active", 2);
  expect(readVaultKeys().size).toBe(2);
  vi.stubEnv("VAULT_SEALED_RING", sealed);
  expect(readVaultKeys).toThrow(/authenticate/);
});

it("holds production even with a release pin and a warmed reader", () => {
  requireSealedFixture();
  expect(readVaultKeys().size).toBe(2);
  vi.stubEnv("VERCEL_ENV", "production");
  expect(readVaultKeys).toThrow(/on hold/);
  vi.stubEnv("VERCEL_ENV", undefined);
  expect(readVaultKeys).toThrow(/on hold/);
});

it("rejects dropped and reassigned IDs when preparing the next approval", () => {
  requireSealedFixture();
  const { active } = JSON.parse(ring);
  for (const candidate of [{ active }, { active, old: crypto.randomBytes(32).toString("hex") }]) {
    expect(() => approveFixture(publicKey, JSON.stringify(candidate), "active", 2)).toThrow(/historical/);
  }
});

it("rejects a reverted build, absent checkpoint and scope-changing plaintext downgrade", () => {
  requireSealedFixture();
  const old = approvedVault();
  expect(readVaultKeys().size).toBe(2);
  approveFixture(publicKey, ring, "active", 2);
  expect(readVaultKeys().size).toBe(2);
  vi.mocked(approvedVault).mockReturnValue(old);
  vi.stubEnv("VAULT_GENERATION", "1");
  expect(readVaultKeys).toThrow(/checkpoint/);
  vi.mocked(checkpoint.readCheckpoint).mockReturnValue(null);
  expect(readVaultKeys).toThrow(/checkpoint/);
  for (const name of ["VAULT_GENERATION", "VAULT_SEALED_RING", "VAULT_MLKEM_PRIVATE_KEY", "VAULT_REQUIRE_SEALED"]) {
    vi.stubEnv(name, undefined);
  }
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", ring);
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(readVaultKeys).toThrow(/explicit/);
  vi.mocked(approvedVault).mockReturnValue(null);
  vi.mocked(checkpoint.readCheckpoint).mockReturnValue("0".repeat(64));
  expect(readVaultKeys).toThrow(/explicit/);
});

it("rejects non-round-tripping IDs and duplicate release pins", () => {
  for (const id of ["a\0b", "\ud800"]) {
    expect(() => parseVaultRing(JSON.stringify({ [id]: JSON.parse(ring).old }), id)).toThrow(/entry/);
  }
  requireSealedFixture();
  const pin = approvedVault()!;
  expect(() => retainedKeys(parseVaultRing(ring, "active"), {
    ...pin, retained: [pin.retained[0], pin.retained[0]],
  })).toThrow(/Duplicate/);
});

it("rejects literal and escaped duplicate identifiers while accepting colons within IDs", () => {
  const { active, old } = JSON.parse(ring);
  for (const alias of ["active", "\\u0061ctive"]) {
    const raw = '{"active":"' + old + '","' + alias + '":"' + active + '"}';
    expect(() => parseVaultRing(raw, "active")).toThrow(/Duplicate/);
  }
  expect(parseVaultRing(JSON.stringify({ "id:1": active }), "id:1").size).toBe(1);
});

it("rejects plaintext fallback after a successful sealed read", () => {
  requireSealedFixture();
  expect(readVaultKeys().size).toBe(2);
  vi.stubEnv("VAULT_SEALED_RING", undefined);
  vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", ring);
  expect(readVaultKeys).toThrow(/both sealed/);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEY", crypto.randomBytes(32).toString("hex"));
  expect(readVaultKeys).toThrow(/both sealed/);
});

it("rejects missing active keys and invalid rings even after successful decryption", () => {
  requireSealedFixture();
  for (const raw of ["{", "[]", "null", "{}", '{"active":"invalid"}']) {
    expect(() => parseVaultRing(openVaultRing(sealVaultRing(raw, publicKey), secret), "active")).toThrow(/ring/);
  }
});

it("rejects truncated and noncanonical inputs with a uniform error", () => {
  const bytes = Buffer.from(sealed.slice(7), "base64");
  const truncated = [0, 1088, 1100, 1116, bytes.length - 1].map(
    end => "de-pq1:" + bytes.subarray(0, end).toString("base64"),
  );
  const error = "Unable to authenticate the sealed vault key ring. Check the envelope, private key and Node runtime.";
  for (const value of [...truncated, sealed + " ", sealed + "!"]) {
    expect(() => openVaultRing(value, secret)).toThrow(error);
  }
  expect(() => openVaultRing(sealed, secret + " ")).toThrow(error);
});

it("rejects a different KEM parameter set in both directions", () => {
  const other = crypto.generateKeyPairSync("ml-kem-512");
  const der = other.privateKey.export({ type: "pkcs8", format: "der" });
  expect(() => sealVaultRing(ring, other.publicKey)).toThrow(/ML-KEM-768/);
  expect(() => openVaultRing(sealed, der.toString("base64"))).toThrow(/authenticate/);
});

it("preserves MFA account binding and requires historical audit keys", () => {
  requireSealedFixture();
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "old");
  approveFixture(publicKey, ring, "old", 2);
  const packed = packMfaSecret("fixture", "user-a");
  const signature = auditSignature("event", "old");
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "active");
  approveFixture(publicKey, ring, "active", 3);
  expect(unpackMfaSecret(packed, "user-a")).toBe("fixture");
  expect(() => unpackMfaSecret(packed, "user-b")).toThrow();
  expect(auditSignature("event", "old")).toBe(signature);
  vi.stubEnv("VAULT_SEALED_RING", sealVaultRing(JSON.stringify({ active: JSON.parse(ring).active }), publicKey));
  expect(() => auditSignature("event", "old")).toThrow(/authenticate/);
  expect(() => unpackMfaSecret(packed, "user-a")).toThrow();
});

it("preserves old records, signatures and new writes when switching to sealed keys", () => {
  vi.stubEnv("VAULT_ENCRYPTION_KEY", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", ring);
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "old");
  const plain = Buffer.from("family letter");
  const old = encryptBuffer(plain, "legacy", "a");
  const signature = auditSignature("event", "old");
  requireSealedFixture();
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
  vi.stubEnv("VAULT_REQUIRE_SEALED", "true");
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
