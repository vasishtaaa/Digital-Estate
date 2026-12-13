import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptBuffer,
  decryptText,
  encryptBuffer,
  encryptText,
  hashPassword,
  signDownloadToken,
  signSessionCookie,
  unwrapDataKey,
  verifyDownloadToken,
  verifyPassword,
  verifySessionCookie,
  wrapDataKey,
} from "@/lib/security/crypto";
import {
  GENESIS_AUDIT_HASH,
  computeAuditEntryHash,
  verifyAuditLogChain,
} from "@/lib/services/audit";
import type { AuditLogEntry } from "@/types/database";
import { validateUploadedFile } from "@/lib/security/file-validation";
import { checkRateLimit, resetRateLimitForTests } from "@/lib/security/rate-limit";
import { computeTotpCode, generateTotpSecret, verifyTotpCode } from "@/lib/security/totp";
import { hasDisallowedCredentialWarning } from "@/lib/validation/schemas";

describe("Security & Cryptography Primitives", () => {
  it("encrypts and decrypts buffers with envelope encryption (unique DEK + unique nonce)", () => {
    const plaintext = Buffer.from("%PDF-1.4\nConfidential Family Policy", "utf8");
    const enc1 = encryptBuffer(plaintext, "vault:est-1:asset-1");
    const enc2 = encryptBuffer(plaintext, "vault:est-1:asset-1");

    expect(enc1.keyId.startsWith("env:v2:")).toBe(true);
    expect(enc2.keyId.startsWith("env:v2:")).toBe(true);
    expect(enc1.iv).not.toBe(enc2.iv);
    expect(enc1.keyId).not.toBe(enc2.keyId);
    expect(enc1.ciphertext.equals(plaintext)).toBe(false);

    const dec = decryptBuffer(
      enc1.ciphertext,
      enc1.iv,
      enc1.authTag,
      "vault:est-1:asset-1",
      enc1.keyId
    );
    expect(dec.equals(plaintext)).toBe(true);

    // Wrong context KEK must fail to unwrap DEK
    expect(() =>
      decryptBuffer(
        enc1.ciphertext,
        enc1.iv,
        enc1.authTag,
        "vault:est-2:asset-9",
        enc1.keyId
      )
    ).toThrow();

    // Direct wrap/unwrap DEK verification
    const dek = crypto.randomBytes(32);
    const wrapped = wrapDataKey(dek, "vault:est-1:asset-1");
    expect(unwrapDataKey(wrapped, "vault:est-1:asset-1").equals(dek)).toBe(true);
    expect(() => unwrapDataKey(wrapped, "vault:wrong:context")).toThrow();
  });

  it("encrypts and decrypts legacy message strings with envelope key metadata", () => {
    const enc = encryptText("Private letter body", "legacy:est-1");
    expect(enc.keyId.startsWith("env:v2:")).toBe(true);
    const dec = decryptText(
      enc.ciphertextBase64,
      enc.iv,
      enc.authTag,
      "legacy:est-1",
      enc.keyId
    );
    expect(dec).toBe("Private letter body");
  });

  it("hashes passwords with scrypt and verifies securely", () => {
    const { hash, salt } = hashPassword("VaultPass!2026");
    expect(hash).not.toContain("VaultPass");
    expect(verifyPassword("VaultPass!2026", hash, salt)).toBe(true);
    expect(verifyPassword("WrongPass!2026", hash, salt)).toBe(false);
  });

  it("signs and validates session cookies with HMAC-SHA256", () => {
    const token = signSessionCookie({
      sid: "sess-1",
      uid: "user-1",
      exp: Date.now() + 60_000,
    });
    const verified = verifySessionCookie(token);
    expect(verified?.uid).toBe("user-1");

    const tampered = token.slice(0, -3) + "xxx";
    expect(verifySessionCookie(tampered)).toBeNull();
  });

  it("generates and verifies RFC 6238 TOTP MFA codes", () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    const code = computeTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, now)).toBe(true);
    expect(verifyTotpCode(secret, "000000", now + 600_000)).toBe(false);
  });

  it("validates uploaded file signatures and blocks executable/HTML payloads", () => {
    const validPdf = Buffer.from("%PDF-1.4\n1 0 obj << >> endobj", "utf8");
    const ok = validateUploadedFile("../policy.pdf", "application/pdf", validPdf);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.data.sanitizedFilename).toBe("policy.pdf");
      expect(ok.data.previewSafe).toBe(true);
    }

    const htmlPayload = Buffer.from("<script>alert(1)</script>", "utf8");
    const blockedHtml = validateUploadedFile("evil.html", "text/html", htmlPayload);
    expect(blockedHtml.ok).toBe(false);

    // MIME & magic-byte spoofing attempt
    const spoofed = validateUploadedFile("fake.pdf", "application/pdf", htmlPayload);
    expect(spoofed.ok).toBe(false);
  });

  it("flags unsafe raw credentials such as seed phrases and PINs", () => {
    expect(hasDisallowedCredentialWarning("My 12-word seed phrase is...")).toBeTruthy();
    expect(hasDisallowedCredentialWarning("ATM PIN 4455")).toBeTruthy();
    expect(
      hasDisallowedCredentialWarning("Horizon Life Policy POL-****-8841")
    ).toBeNull();
  });

  it("enforces sliding-window rate limits", () => {
    resetRateLimitForTests("unit-test:");
    expect(checkRateLimit("unit-test:1", 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit("unit-test:1", 2, 10_000).allowed).toBe(true);
    const blocked = checkRateLimit("unit-test:1", 2, 10_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("issues and verifies short-lived user-bound signed download tokens", () => {
    const now = 1_700_000_000_000;
    const token = signDownloadToken(
      { rt: "vault_file", rid: "file-1", uid: "user-1", mode: "download" },
      300,
      now
    );

    expect(
      verifyDownloadToken(
        token,
        { rt: "vault_file", rid: "file-1", uid: "user-1", mode: "download" },
        now + 60_000
      )
    ).not.toBeNull();

    // Expired token rejected
    expect(
      verifyDownloadToken(
        token,
        { rt: "vault_file", rid: "file-1", uid: "user-1", mode: "download" },
        now + 301_000
      )
    ).toBeNull();

    // Wrong user, file, or mode rejected
    expect(
      verifyDownloadToken(
        token,
        { rt: "vault_file", rid: "file-1", uid: "user-2", mode: "download" },
        now + 1000
      )
    ).toBeNull();
    expect(
      verifyDownloadToken(
        token,
        { rt: "vault_file", rid: "file-2", uid: "user-1", mode: "download" },
        now + 1000
      )
    ).toBeNull();
    expect(
      verifyDownloadToken(
        token,
        { rt: "vault_file", rid: "file-1", uid: "user-1", mode: "preview" },
        now + 1000
      )
    ).toBeNull();
  });

  it("verifies hash-chained audit logs and detects tampering or deleted entries", () => {
    const makeEntry = (
      id: string,
      action: string,
      prevHash: string,
      ts: string
    ): AuditLogEntry => {
      const meta = { detail: action };
      const entryHash = computeAuditEntryHash(prevHash, {
        estate_id: "est-1",
        actor_id: "user-1",
        actor_email: "owner@test.local",
        actor_role: "owner",
        action,
        resource_type: "asset",
        resource_id: id,
        status: "success",
        metadata: meta,
      });
      return {
        id,
        estate_id: "est-1",
        actor_id: "user-1",
        actor_email: "owner@test.local",
        actor_role: "owner",
        action,
        resource_type: "asset",
        resource_id: id,
        status: "success",
        metadata_json: { ...meta, _chain: { prevHash, entryHash } },
        ip_address: "127.0.0.1",
        created_at: ts,
      };
    };

    const e1 = makeEntry("1", "asset.create", GENESIS_AUDIT_HASH, "2026-01-01T00:00:01.000Z");
    const h1 = (e1.metadata_json._chain as { entryHash: string }).entryHash;
    const e2 = makeEntry("2", "asset.update", h1, "2026-01-01T00:00:02.000Z");
    const h2 = (e2.metadata_json._chain as { entryHash: string }).entryHash;
    const e3 = makeEntry("3", "asset.delete", h2, "2026-01-01T00:00:03.000Z");

    expect(verifyAuditLogChain([e3, e1, e2]).valid).toBe(true);

    // Tampered action detects row modification
    const tampered = { ...e2, action: "asset.tampered" };
    const tamperResult = verifyAuditLogChain([e1, tampered, e3]);
    expect(tamperResult.valid).toBe(false);
    expect(tamperResult.brokenAtId).toBe("2");

    // Deleted middle entry breaks prevHash link
    const deletedResult = verifyAuditLogChain([e1, e3]);
    expect(deletedResult.valid).toBe(false);
    expect(deletedResult.brokenAtId).toBe("3");
  });
});
