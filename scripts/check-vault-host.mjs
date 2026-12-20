import { generateKeyPairSync, randomBytes } from "node:crypto";
import { readCheckpoint } from "../src/lib/security/vault-checkpoint.ts";
import { openVaultRing, recipientFingerprint, sealVaultRing } from "../src/lib/security/vault-envelope.ts";

// An operator supplies the expected digest independently of the mounted file.
// No application secrets, production configuration or approval are required.
export function verifyHost(expected) {
  if (readCheckpoint() !== expected) throw new Error("Missing or mismatched vault checkpoint.");
  const { publicKey, privateKey } = generateKeyPairSync("ml-kem-768");
  const probe = randomBytes(32).toString("hex");
  const envelope = sealVaultRing(probe, publicKey);
  const fingerprint = recipientFingerprint(publicKey);
  const der = privateKey.export({ type: "pkcs8", format: "der" });
  try {
    const recovered = openVaultRing(envelope, der.toString("base64"), value => value === fingerprint);
    if (recovered !== probe) throw new Error("Runtime round trip failed.");
  } finally {
    der.fill(0);
  }
  if (readCheckpoint() !== expected) throw new Error("Checkpoint changed during verification.");
}

if (import.meta.main) {
  const [expected, ...extra] = process.argv.slice(2);
  if (extra.length || !/^[a-f0-9]{64}$/.test(expected ?? "")) {
    console.error("Supply exactly one independently verified checkpoint SHA-256.");
    process.exitCode = 2;
  } else {
    try {
      if (process.platform !== "linux" || process.getuid() === 0) {
        throw new Error("Run as the unprivileged Linux application user.");
      }
      verifyHost(expected);
      console.log("Checkpoint and disposable ML-KEM round trip verified. No release authorized.");
    } catch (error) {
      console.error("Vault host check failed.", error.message);
      process.exitCode = 1;
    }
  }
}
