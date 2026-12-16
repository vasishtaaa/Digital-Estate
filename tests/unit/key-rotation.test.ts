import { createHash, randomBytes } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { decryptBuffer, encryptBuffer } from "@/lib/security/crypto";

afterEach(() => vi.unstubAllEnvs());

it("opens pre-rotation files by their stored ID and binds new vault files to their record", () => {
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", undefined);
  const v1 = randomBytes(32).toString("hex");
  vi.stubEnv("VAULT_ENCRYPTION_KEY", v1);
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "v1");
  const data = Buffer.from("private document");
  const context = "vault:estate:asset";
  const old = encryptBuffer(data, context);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", JSON.stringify({ v1, v2: randomBytes(32).toString("hex") }));
  vi.stubEnv("VAULT_ENCRYPTION_KEY", "");
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "v2");
  expect(decryptBuffer(old.ciphertext, old.iv, old.authTag, context, old.keyId)).toEqual(data);
  const fresh = encryptBuffer(data, context, "file-id");
  expect(fresh.keyId).toBe("v2");
  expect(fresh.checksum).not.toBe(createHash("sha256").update(data).digest("hex"));
  expect(decryptBuffer(fresh.ciphertext, fresh.iv, fresh.authTag, context, "v2", "file-id")).toEqual(data);
  expect(() => decryptBuffer(fresh.ciphertext, fresh.iv, fresh.authTag, context, "v2", "different")).toThrow();
  expect(() => decryptBuffer(old.ciphertext, old.iv, old.authTag, context, "missing")).toThrow();
});
