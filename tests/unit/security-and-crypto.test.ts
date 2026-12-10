import { describe, expect, it } from "vitest";
import {
  decryptBuffer,
  decryptText,
  encryptBuffer,
  encryptText,
  hashPassword,
  signSessionCookie,
  verifyPassword,
  verifySessionCookie,
} from "@/lib/security/crypto";
import { validateUploadedFile } from "@/lib/security/file-validation";
import { checkRateLimit, resetRateLimitForTests } from "@/lib/security/rate-limit";
import { computeTotpCode, generateTotpSecret, verifyTotpStep } from "@/lib/security/totp";
import { hasDisallowedCredentialWarning } from "@/lib/validation/schemas";

describe("Security & Cryptography Primitives", () => {
  it("rejects malformed persisted password hashes or salts without throwing", async () => {
    const cases: Array<[unknown, unknown]> = [
      [null, "stored-salt"],
      [false, "stored-salt"],
      ["ab".repeat(64), 42],
      ["ab".repeat(64), ""],
      ["scrypt$65536$8$2$invalid$" + "ab".repeat(64), "ignored"],
      ["scrypt$999999999$8$2$" + "ab".repeat(16) + "$" + "ab".repeat(64), "ignored"],
    ];
    for (const [hash, salt] of cases) {
      await expect(verifyPassword("passphrase", hash, salt)).resolves.toBe(false);
    }
  });

  it("encrypts and decrypts buffers with AES-256-GCM and unique IVs", () => {
    const plaintext = Buffer.from("%PDF-1.4\nConfidential Family Policy", "utf8");
    const enc1 = encryptBuffer(plaintext, "vault:est-1:asset-1");
    const enc2 = encryptBuffer(plaintext, "vault:est-1:asset-1");

    expect(enc1.iv).not.toBe(enc2.iv);
    expect(enc1.ciphertext.equals(plaintext)).toBe(false);

    const dec = decryptBuffer(
      enc1.ciphertext,
      enc1.iv,
      enc1.authTag,
      "vault:est-1:asset-1", enc1.keyId
    );
    expect(dec.equals(plaintext)).toBe(true);

    // Wrong context HKDF key must fail authentication
    expect(() =>
      decryptBuffer(enc1.ciphertext, enc1.iv, enc1.authTag, "vault:est-2:asset-9", enc1.keyId)
    ).toThrow();
  });

  it("encrypts and decrypts legacy message strings", () => {
    const enc = encryptText("Private letter body", "legacy:est-1");
    const dec = decryptText(enc.ciphertextBase64, enc.iv, enc.authTag, "legacy:est-1", enc.keyId);
    expect(dec).toBe("Private letter body");
  });

  it("hashes passwords with scrypt and verifies securely", async () => {
    const { hash, salt } = await hashPassword("VaultPass!2026");
    expect(hash).not.toContain("VaultPass");
    expect(await verifyPassword("VaultPass!2026", hash, salt)).toBe(true);
    expect(await verifyPassword("WrongPass!2026", hash, salt)).toBe(false);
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
    expect(verifyTotpStep(secret, code, now)).toBe(Math.floor(now / 30000));
    expect(verifyTotpStep(secret, "invalid", now + 600_000)).toBeNull();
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
    for (const label of ["private key", "recovery-phrase", "passcode", "PIN"]) {
      expect(hasDisallowedCredentialWarning(label)).toBeTruthy();
    }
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
});
