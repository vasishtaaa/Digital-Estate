import { getActiveKeyId, readSecret, readVaultKeys } from "./env-validation";
import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getMasterKeyBytes(keyId: string): Buffer {
  const keys = readVaultKeys();
  if (!keys.has(keyId)) throw new Error("Vault key unavailable.");
  const configured = keys.get(keyId);
  if (configured) return Buffer.from(configured, "hex");
  return crypto
    .createHash("sha256")
    .update(`digitalestate-dev-key:${process.cwd()}`)
    .digest();
}


function getSessionSigningSecret(): Buffer {
  const configured = readSecret("AUTH_SESSION_SECRET");
  if (configured) return Buffer.from(configured, "utf8");
  return crypto
    .createHash("sha256")
    .update(`digitalestate-dev-session:${process.cwd()}`)
    .digest();
}

function deriveContextKey(context: string, keyId: string): Buffer {
  const master = getMasterKeyBytes(keyId);
  const salt = Buffer.from("DigitalEstate-HKDF-Salt-v1", "utf8");
  const info = Buffer.from(`digitalestate:${context}`, "utf8");
  return Buffer.from(crypto.hkdfSync("sha256", master, salt, info, 32));
}

export function auditSignature(payload: string, keyId: string): string {
  return crypto.createHmac("sha256", deriveContextKey("audit-entry-v1", keyId))
    .update(payload).digest("hex");
}

export interface EncryptedPayload {
  ciphertext: Buffer;
  iv: string;
  authTag: string;
  keyId: string;
  checksum: string;
}

export function encryptBuffer(plaintext: Buffer, context: string, recordId?: string): EncryptedPayload {
  const keyId = getActiveKeyId();
  const binding = recordId ? JSON.stringify([context, recordId]) : context;
  const key = deriveContextKey(binding, keyId);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  if (recordId) cipher.setAAD(Buffer.from(binding));
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const checksum = crypto.createHmac("sha256", deriveContextKey("checksum", keyId)).update(plaintext).digest("hex");

  return {
    ciphertext: encrypted,
    iv: (recordId ? "r1:" : "") + iv.toString("base64"),
    authTag: authTag.toString("base64"),
    keyId,
    checksum,
  };
}

export function decryptBuffer(
  ciphertext: Buffer,
  ivBase64: string,
  authTagBase64: string,
  context: string,
  keyId: string,
  recordId?: string
): Buffer {
  const bound = ivBase64.startsWith("r1:");
  if (bound && !recordId) throw new Error("Missing vault record ID.");
  const binding = bound ? JSON.stringify([context, recordId]) : context;
  const key = deriveContextKey(binding, keyId);
  const iv = Buffer.from(bound ? ivBase64.slice(3) : ivBase64, "base64");
  const authTag = Buffer.from(authTagBase64, "base64");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
  if (bound) decipher.setAAD(Buffer.from(binding));
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function encryptText(
  plaintext: string,
  context: string,
  recordId?: string
): { ciphertextBase64: string; iv: string; authTag: string; keyId: string } {
  const res = encryptBuffer(Buffer.from(plaintext, "utf8"), context, recordId);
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
  keyId: string,
  recordId?: string
): string {
  const buf = decryptBuffer(
    Buffer.from(ciphertextBase64, "base64"),
    ivBase64,
    authTagBase64,
    context,
    keyId,
    recordId
  );
  return buf.toString("utf8");
}

export function packMfaSecret(secret: string, userId: string): string {
  const enc = encryptText(secret, "mfa:" + userId);
  return [enc.ciphertextBase64, enc.iv, enc.authTag, Buffer.from(enc.keyId).toString("base64url")].join(".");
}

export function unpackMfaSecret(packed: string, userId: string): string {
  const parts = packed.split(".");
  const [body, iv, tag, encodedId] = parts;
  const context = "mfa:" + userId;
  if (parts.length === 4) return decryptText(body, iv, tag, context, Buffer.from(encodedId, "base64url").toString());
  // Original MFA records did not retain a key ID. GCM authenticates the match.
  if (parts.length === 3) {
    for (const id of readVaultKeys().keys()) {
      try { return decryptText(body, iv, tag, context, id); } catch { continue; }
    }
  }
  throw new Error("Unable to open the authentication factor.");
}

const currentCost = { N: 65536, r: 8, p: 2 };
const legacyCost = { N: 16384, r: 8, p: 1 };

function derivePassword(password: string, salt: string, cost: typeof currentCost): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { ...cost, maxmem: 128 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = await derivePassword(password, salt, currentCost);
  const { N, r, p } = currentCost;
  return { hash: ["scrypt", N, r, p, salt, key.toString("hex")].join("$"), salt };
}

export async function verifyPassword(password: string, hash: unknown, salt: unknown): Promise<boolean> {
  if (typeof hash !== "string") return false;
  let expected = hash;
  let cost = legacyCost;
  if (hash.startsWith("scrypt$")) {
    const parts = hash.split("$");
    if (parts.length !== 6 || parts.slice(1, 4).join("$") !== "65536$8$2" || !/^[0-9a-f]{32}$/.test(parts[4])) return false;
    salt = parts[4];
    expected = parts[5];
    cost = currentCost;
  }
  if (!/^[0-9a-f]{128}$/i.test(expected) || typeof salt !== "string" || !salt) return false;
  const derived = await derivePassword(password, salt, cost);
  return crypto.timingSafeEqual(derived, Buffer.from(expected, "hex"));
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
  tok?: string;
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
