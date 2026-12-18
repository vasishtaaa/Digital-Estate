import { createPublicKey, generateKeyPairSync } from "node:crypto";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { checkpointDigest, sealVaultRing, openVaultRing, parseVaultRing, recipientFingerprint, releaseDigest, retainedKeys } from "../src/lib/security/vault-envelope.ts";
import { approvedVault } from "../src/lib/security/vault-policy.ts";

const activeId = process.env.VAULT_ENCRYPTION_KEY_ID?.trim() || "v1-local-master";
const options = { flag: "wx", mode: 0o600 };

function newDirectory(name) {
  const target = resolve(name);
  const output = join(realpathSync(dirname(target)), basename(target));
  const root = realpathSync(fileURLToPath(new URL("..", import.meta.url)));
  const path = relative(root, output);
  if (!isAbsolute(path) && !/^\.\.([\\/]|$)/.test(path)) throw new Error("Choose a location outside the repository.");
  mkdirSync(output, { mode: 0o700 });
  return output;
}

function sourceRing() {
  const { VAULT_ENCRYPTION_KEY: single, VAULT_ENCRYPTION_KEYS: ring } = process.env;
  if ((single === undefined) === (ring === undefined)) throw new Error("Supply exactly one plaintext vault source.");
  return parseVaultRing(ring ?? JSON.stringify({ [activeId]: single.trim() }), activeId);
}

function run([command, ...args]) {
  if (command === "keygen" && args.length === 1) {
    const { privateKey, publicKey } = generateKeyPairSync("ml-kem-768");
    const secret = privateKey.export({ format: "der", type: "pkcs8" });
    try {
      const output = newDirectory(args[0]);
      writeFileSync(join(output, "VAULT_MLKEM_PRIVATE_KEY"), secret.toString("base64"), options);
      writeFileSync(join(output, "recipient.pem"), publicKey.export({ format: "pem", type: "spki" }), options);
      console.log("Recipient SHA-256", recipientFingerprint(publicKey));
      console.log("Created an ML-KEM-768 key pair. Transfer only recipient.pem to the sealing host.");
    } finally {
      secret.fill(0);
    }
    return;
  }
  if (command === "seal" && args.length === 2) {
    const pem = readFileSync(args[0], "utf8");
    if (!pem.startsWith("-----BEGIN PUBLIC KEY-----")) throw new Error("Supply the public recipient.pem file.");
    const recipient = createPublicKey(pem);
    if (recipientFingerprint(recipient) !== process.env.VAULT_RECIPIENT_SHA256) {
      throw new Error("Recipient does not match the independently supplied VAULT_RECIPIENT_SHA256.");
    }
    const envelope = sealVaultRing(JSON.stringify(Object.fromEntries(sourceRing())), recipient);
    writeFileSync(join(newDirectory(args[1]), "VAULT_SEALED_RING"), envelope, options);
    console.log("Sealed the key ring. Verify recovery before switching the application.");
    return;
  }
  if ((command === "verify" && args.length === 2) || (command === "propose" && args.length === 4)) {
    const secret = readFileSync(args[0], "utf8").trim();
    const envelope = readFileSync(args[1], "utf8").trim();
    const expected = sourceRing();
    const fingerprint = process.env.VAULT_RECIPIENT_SHA256;
    const recovered = parseVaultRing(openVaultRing(envelope, secret, value => value === fingerprint), activeId);
    if (expected.size !== recovered.size || [...expected].some(([id, key]) => recovered.get(id) !== key)) {
      throw new Error("Recovered keys differ from the supplied source.");
    }
    const prior = approvedVault();
    const retained = retainedKeys(recovered, prior);
    if (command === "propose") {
      const scope = args[2];
      if (!["test", "development", "preview", "production"].includes(scope) || (prior && prior.scope !== scope)) {
        throw new Error("Invalid or mismatched release scope.");
      }
      const generation = (prior?.generation ?? 0) + 1;
      if (!Number.isSafeInteger(generation)) throw new Error("Invalid generation.");
      const digest = releaseDigest(scope, generation, activeId, fingerprint, envelope);
      const proposal = { scope, generation, digest, retained };
      const output = newDirectory(args[3]);
      writeFileSync(join(output, "proposal.json"), JSON.stringify(proposal, null, 2), options);
      writeFileSync(join(output, "candidate.sha256"), checkpointDigest(proposal), options);
      console.log("Offline proposal only. No release approved.");
    }
    console.log("Recovery verified against every supplied vault key.");
    return;
  }
  throw new Error("Usage: vault:pqc keygen <new-dir> | seal <recipient.pem> <new-dir> | verify <private-key-file> <sealed-ring-file> | propose <private-key-file> <sealed-ring-file> <scope> <new-dir>");
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
