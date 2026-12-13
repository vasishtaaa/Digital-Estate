import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const DEK_LENGTH = 32;
const ENVELOPE_PREFIX = "env:v2:";

function getMasterKeyBytes(): Buffer {
  const configured =
    process.env.VAULT_ENCRYPTION_KEY?.trim() || process.env.KMS_MASTER_KEY?.trim();
  if (configured && /^[0-9a-fA-F]{64}$/.test(configured)) {
    return Buffer.from(configured, "hex");
  }
  if (configured && configured.length >= 32) {
    return crypto.createHash("sha256").update(configured).digest();
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "VAULT_ENCRYPTION_KEY must be configured with 64 hex characters in production."
    );
  }
  // Ephemeral deterministic dev fallback derived only if .env.local is missing in dev/test
  return crypto
    .createHash("sha256")
    .update(`digitalestate-dev-key:${process.cwd()}`)
    .digest();
}

export function getActiveKeyId(): string {
  return (
    process.env.VAULT_ENCRYPTION_KEY_ID?.trim() ||
    process.env.KMS_KEY_ID?.trim() ||
    "v1-local-master"
  );
}

function getSessionSigningSecret(): Buffer {
  const configured = process.env.AUTH_SESSION_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return Buffer.from(configured, "utf8");
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SESSION_SECRET must be configured in production.");
  }
  return crypto
    .createHash("sha256")
    .update(`digitalestate-dev-session:${process.cwd()}`)
    .digest();
}

function deriveContextKey(context: string): Buffer {
  const master = getMasterKeyBytes();
  const salt = Buffer.from("DigitalEstate-HKDF-Salt-v1", "utf8");
  const info = Buffer.from(`digitalestate:${context}`, "utf8");
  return Buffer.from(crypto.hkdfSync("sha256", master, salt, info, 32));
}

export interface EncryptedPayload {
  ciphertext: Buffer;
  iv: string;
  authTag: string;
  keyId: string;
  sha256Plaintext: string;
}

/**
 * Wrap a 32-byte per-file Data Encryption Key (DEK) using a context-derived
 * Key Encryption Key (KEK) from the server master key and a unique 12-byte nonce.
 */
export function wrapDataKey(dek: Buffer, context: string): string {
  const kek = deriveContextKey(`kek:${context}`);
  const wrapIv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, kek, wrapIv);
  const wrappedDek = Buffer.concat([cipher.update(dek), cipher.final()]);
  const wrapAuthTag = cipher.getAuthTag();
  return `${ENVELOPE_PREFIX}${getActiveKeyId()}:${wrapIv.toString("base64")}:${wrapAuthTag.toString("base64")}:${wrappedDek.toString("base64")}`;
}

/**
 * Unwrap a versioned envelope DEK using the server master KEK.
 */
export function unwrapDataKey(keyMetadata: string, context: string): Buffer {
  if (!keyMetadata.startsWith(ENVELOPE_PREFIX)) {
    throw new Error("Unsupported or non-envelope key metadata.");
  }
  const rest = keyMetadata.slice(ENVELOPE_PREFIX.length);
  const parts = rest.split(":");
  if (parts.length !== 4) {
    throw new Error("Malformed envelope key metadata.");
  }
  const [, wrapIvB64, wrapTagB64, wrappedDekB64] = parts;
  const kek = deriveContextKey(`kek:${context}`);
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    kek,
    Buffer.from(wrapIvB64, "base64")
  );
  decipher.setAuthTag(Buffer.from(wrapTagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(wrappedDekB64, "base64")),
    decipher.final(),
  ]);
}

/**
 * Envelope-encrypt a buffer: generates a unique 256-bit DEK and unique 12-byte
 * nonce for the payload, then wraps the DEK with the master KEK and a second
 * unique 12-byte nonce.
 */
export function encryptBuffer(plaintext: Buffer, context: string): EncryptedPayload {
  const dek = crypto.randomBytes(DEK_LENGTH);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, dek, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const sha256Plaintext = crypto.createHash("sha256").update(plaintext).digest("hex");
  const wrappedKeyMetadata = wrapDataKey(dek, context);

  return {
    ciphertext: encrypted,
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    keyId: wrappedKeyMetadata,
    sha256Plaintext,
  };
}

export function decryptBuffer(
  ciphertext: Buffer,
  ivBase64: string,
  authTagBase64: string,
  context: string,
  keyId?: string
): Buffer {
  const key =
    keyId && keyId.startsWith(ENVELOPE_PREFIX)
      ? unwrapDataKey(keyId, context)
      : deriveContextKey(context);
  const iv = Buffer.from(ivBase64, "base64");
  const authTag = Buffer.from(authTagBase64, "base64");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function encryptText(
  plaintext: string,
  context: string
): { ciphertextBase64: string; iv: string; authTag: string; keyId: string } {
  const res = encryptBuffer(Buffer.from(plaintext, "utf8"), context);
  return {
    ciphertextBase64: res.ciphertext.toString("base64"),
    iv: res.iv,
    authTag: res.authTag,
    keyId: res.keyId,
  };
}

export function decryptText(
  ciphertextBase64: string,
  ivBase64: string,
  authTagBase64: string,
  context: string,
  keyId?: string
): string {
  const buf = decryptBuffer(
    Buffer.from(ciphertextBase64, "base64"),
    ivBase64,
    authTagBase64,
    context,
    keyId
  );
  return buf.toString("utf8");
}

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return { hash: derived.toString("hex"), salt };
}

export function verifyPassword(
  password: string,
  storedHashHex: string,
  storedSalt: string
): boolean {
  const derived = crypto.scryptSync(password, storedSalt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  const stored = Buffer.from(storedHashHex, "hex");
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function hashToken(rawToken: string): string {
  return crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(rawToken)
    .digest("hex");
}

export function generateRandomToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString("base64url");
}

export interface SignedSessionPayload {
  sid: string;
  uid: string;
  exp: number;
}

export function signSessionCookie(payload: SignedSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionCookie(token: string): SignedSessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SignedSessionPayload;
    if (!parsed.sid || !parsed.uid || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface SignedDownloadPayload {
  rt: "vault_file" | "evidence" | "legacy_attachment";
  rid: string;
  uid: string;
  mode: "preview" | "download";
  exp: number;
}

export const DEFAULT_SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

export function signDownloadToken(
  params: Omit<SignedDownloadPayload, "exp">,
  ttlSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS,
  nowMs = Date.now()
): string {
  const payload: SignedDownloadPayload = {
    ...params,
    exp: nowMs + ttlSeconds * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(`dl:${encoded}`)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyDownloadToken(
  token: string,
  expected: {
    rt: SignedDownloadPayload["rt"];
    rid: string;
    uid: string;
    mode: SignedDownloadPayload["mode"];
  },
  nowMs = Date.now()
): SignedDownloadPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSessionSigningSecret())
    .update(`dl:${encoded}`)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SignedDownloadPayload;
    if (
      parsed.rt !== expected.rt ||
      parsed.rid !== expected.rid ||
      parsed.uid !== expected.uid ||
      parsed.mode !== expected.mode ||
      !parsed.exp ||
      nowMs > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
