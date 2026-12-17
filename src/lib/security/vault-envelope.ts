import crypto from "node:crypto";

// v1 binary layout: ML-KEM-768 ciphertext | GCM nonce | GCM tag | encrypted key ring.
const version = "de-pq1:";
const purpose = Buffer.from("DigitalEstate/vault-key-ring/ML-KEM-768/HKDF-SHA256/AES-256-GCM/v1");
const kemSize = 1088;
const tagStart = kemSize + 12;
const bodyStart = tagStart + 16;

export function parseVaultRing(raw: string, activeId: string): Map<string, string> {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("Invalid vault key ring JSON."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid vault key ring.");
  const keys = new Map<string, string>();
  for (const [id, key] of Object.entries(parsed)) {
    if (!id || typeof key !== "string" || !/^[0-9a-f]{64}$/i.test(key) || new Set(key.toLowerCase()).size < 8) {
      throw new Error("Invalid vault key ring entry.");
    }
    keys.set(id, key);
  }
  if (!keys.has(activeId)) throw new Error("Active vault key is missing from the ring.");
  return keys;
}

function wrappingKey(secret: Buffer, encapsulation: Buffer) {
  try {
    return Buffer.from(crypto.hkdfSync("sha256", secret, encapsulation, purpose, 32));
  } finally {
    secret.fill(0);
  }
}

export function sealVaultRing(json: string, recipient: crypto.KeyObject): string {
  if (recipient.type !== "public" || recipient.asymmetricKeyType !== "ml-kem-768") {
    throw new Error("Expected an ML-KEM-768 public key.");
  }
  const { ciphertext, sharedKey } = crypto.encapsulate(recipient);
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", wrappingKey(sharedKey, ciphertext), nonce);
  cipher.setAAD(purpose);
  const body = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  return version + Buffer.concat([ciphertext, nonce, cipher.getAuthTag(), body]).toString("base64");
}

export function openVaultRing(envelope: string, privateDer: string): string {
  try {
    if (!envelope.startsWith(version)) throw new Error();
    const bytes = Buffer.from(envelope.slice(version.length), "base64");
    if (bytes.length <= bodyStart || version + bytes.toString("base64") !== envelope) throw new Error();
    const der = Buffer.from(privateDer, "base64");
    let recipient: crypto.KeyObject;
    try {
      if (der.toString("base64") !== privateDer) throw new Error();
      recipient = crypto.createPrivateKey({ key: der, format: "der", type: "pkcs8" });
    } finally {
      der.fill(0);
    }
    if (recipient.asymmetricKeyType !== "ml-kem-768") throw new Error();
    const ciphertext = bytes.subarray(0, kemSize);
    const key = wrappingKey(crypto.decapsulate(recipient, ciphertext), ciphertext);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, bytes.subarray(kemSize, tagStart), { authTagLength: 16 });
    decipher.setAAD(purpose);
    decipher.setAuthTag(bytes.subarray(tagStart, bodyStart));
    return Buffer.concat([decipher.update(bytes.subarray(bodyStart)), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Unable to authenticate the sealed vault key ring. Check the envelope, private key and Node runtime.");
  }
}
