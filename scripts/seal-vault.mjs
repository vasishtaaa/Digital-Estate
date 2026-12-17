import { createPublicKey, generateKeyPairSync } from "node:crypto";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { sealVaultRing, openVaultRing, parseVaultRing } from "../src/lib/security/vault-envelope.ts";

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
    const envelope = sealVaultRing(JSON.stringify(Object.fromEntries(sourceRing())), recipient);
    writeFileSync(join(newDirectory(args[1]), "VAULT_SEALED_RING"), envelope, options);
    console.log("Sealed the key ring. Verify recovery before switching the application.");
    return;
  }
  if (command === "verify" && args.length === 2) {
    const secret = readFileSync(args[0], "utf8").trim();
    const envelope = readFileSync(args[1], "utf8").trim();
    const recovered = parseVaultRing(openVaultRing(envelope, secret), activeId);
    if (process.env.VAULT_ENCRYPTION_KEY !== undefined || process.env.VAULT_ENCRYPTION_KEYS !== undefined) {
      const expected = sourceRing();
      if (expected.size !== recovered.size || [...expected].some(([id, key]) => recovered.get(id) !== key)) {
        throw new Error("Recovered keys differ from the supplied source.");
      }
      console.log("Recovery verified against every supplied vault key.");
    } else {
      console.log("Envelope authenticated and active key found. No source comparison performed.");
    }
    return;
  }
  throw new Error("Usage: vault:pqc keygen <new-dir> | seal <recipient.pem> <new-dir> | verify <private-key-file> <sealed-ring-file>");
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
