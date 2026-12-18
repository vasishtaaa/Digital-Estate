import crypto from "node:crypto";
import type { VaultRelease } from "./vault-policy";

// v1 binary layout: ML-KEM-768 ciphertext | GCM nonce | GCM tag | encrypted key ring.
const version = "de-pq1:";
const purpose = Buffer.from("DigitalEstate/vault-key-ring/ML-KEM-768/HKDF-SHA256/AES-256-GCM/v1");
const kemSize = 1088;
const tagStart = kemSize + 12;
const bodyStart = tagStart + 16;

export function parseVaultRing(raw: string, activeId: string): Map<string, string> {
  if (Buffer.byteLength(raw) > 65536) throw new Error("Oversized vault key ring.");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("Invalid vault key ring JSON."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid vault key ring.");
  const keys = new Map<string, string>();
  for (const [id, key] of Object.entries(parsed)) {
    if (!id || id.trim() !== id || id.includes("\0") || Buffer.from(id).toString() !== id ||
        Buffer.byteLength(id) > 128 || keys.size >= 128 ||
        typeof key !== "string" || !/^[0-9a-f]{64}$/i.test(key) || new Set(key.toLowerCase()).size < 8) {
      throw new Error("Invalid vault key ring entry.");
    }
    keys.set(id, key.toLowerCase());
  }
  // A validated flat string map has exactly one structural colon per decoded ID.
  // Count before accepting JSON.parse's last-wins result, including escaped aliases.
  const separators = raw.replace(/"(?:[^"\\]|\\.)*"/g, "").match(/:/g);
  if ((separators?.length ?? 0) !== keys.size) throw new Error("Duplicate vault key ring ID.");
  if (!keys.has(activeId)) throw new Error("Active vault key is missing from the ring.");
  return keys;
}

function digest(input: string | Buffer) {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function checkpointDigest(pin: VaultRelease) {
  return digest(JSON.stringify(["DigitalEstate/checkpoint/v1", pin.scope, pin.generation, pin.digest, pin.retained]));
}

export function recipientFingerprint(publicKey: crypto.KeyObject) {
  return digest(publicKey.export({ type: "spki", format: "der" }));
}

export function releaseDigest(scope: string, generation: number, active: string, recipient: string, envelope: string) {
  return digest(JSON.stringify(["DigitalEstate/vault-release/v1", scope, generation, active, recipient, envelope]));
}

export function retainedKeys(keys: ReadonlyMap<string, string>, previous: VaultRelease | null) {
  if (previous && new Set(previous.retained.map(([id]) => id)).size !== previous.retained.length) {
    throw new Error("Duplicate retained key ID in vault approval.");
  }
  const pins = new Map<string, string>();
  for (const [id, key] of keys) pins.set(id, digest(JSON.stringify(["DigitalEstate/key/v1", id, key])));
  for (const [id, pin] of previous?.retained ?? []) {
    if (pins.get(id) !== pin) throw new Error("A historical vault key is missing or reassigned.");
  }
  return [...pins];
}

export function openApprovedRing(envelope: string, secret: string, active: string, scope: string,
  generation: string | undefined, approval: VaultRelease) {
  if (approval.scope !== scope || !Number.isSafeInteger(approval.generation) || approval.generation < 1 ||
      String(approval.generation) !== generation) throw new Error("Unapproved vault scope or generation.");
  const raw = openVaultRing(envelope, secret, fingerprint =>
    releaseDigest(scope, approval.generation, active, fingerprint, envelope) === approval.digest);
  const keys = parseVaultRing(raw, active);
  if (retainedKeys(keys, approval).length !== approval.retained.length) throw new Error("Incomplete vault approval.");
  return raw;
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

export function openVaultRing(envelope: string, privateDer: string, authorize?: (fingerprint: string) => boolean): string {
  try {
    if (envelope.length > 90000 || privateDer.length > 8192 || !envelope.startsWith(version)) throw new Error();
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
    if (authorize && !authorize(recipientFingerprint(crypto.createPublicKey(recipient)))) throw new Error();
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
