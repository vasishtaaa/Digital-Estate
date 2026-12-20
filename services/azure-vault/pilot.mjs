// Isolated test provisioning only. All private material stays in memory or Key Vault.
import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, randomBytes } from "node:crypto";
import { brotliCompressSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";
import { checkpointDigest, recipientFingerprint, releaseDigest, retainedKeys, sealVaultRing } from "../../src/lib/security/vault-envelope.ts";

const [operation, deploymentId] = process.argv.slice(2);
const statePath = ".next/pilot-test-state.json";
function deploy(template, deployment, parameters, output) {
  const args = ["deployment", "group", "create", "--subscription", "Azure for Students",
    "-g", "de-vault-student-pilot", "-n", deployment, "--template-file", template,
    "--parameters", "@-", "--query", "properties.outputs." + output + ".value", "-o", "tsv", "--only-show-errors"];
  const result = spawnSync(process.env.AZ_PYTHON || "python", ["-m", "azure.cli", ...args], {
    input: JSON.stringify({ parameters }),
    encoding: "utf8", timeout: 600000,
  });
  if (result.status !== 0 || !result.stdout?.trim()) {
    throw new Error("Pilot deployment failed. Inspect Azure deployment " + deployment + " status.");
  }
  return result.stdout.trim();
}

function provision(name, value) {
  const version = deploy(".next/pilot-secret.json", "test-" + name, { name: { value: name }, value: { value } }, "version");
  if (!/^[a-f0-9]{32}$/i.test(version)) throw new Error("Missing pilot secret version.");
  return version;
}

if (operation === "init") {
  const pair = generateKeyPairSync("ml-kem-768");
  const ring = { test: randomBytes(32).toString("hex") };
  const envelope = sealVaultRing(JSON.stringify(ring), pair.publicKey);
  const pin = {
    scope: "test", generation: 1, retained: retainedKeys(new Map(Object.entries(ring)), null),
    digest: releaseDigest("test", 1, "test", recipientFingerprint(pair.publicKey), envelope),
  };
  const state = { pin, envelope, checkpoint: checkpointDigest(pin) };
  writeFileSync(statePath, JSON.stringify(state), { flag: "wx", mode: 0o600 });
  const der = pair.privateKey.export({ type: "pkcs8", format: "der" });
  try {
    state.recipientVersion = provision("pilot-recipient", der.toString("base64"));
    writeFileSync(statePath, JSON.stringify(state));
  } finally {
    der.fill(0);
  }
  console.log("Created disposable recipient and sealed test release.");
} else if (operation === "deploy") {
  const { pin, checkpoint, envelope, recipientVersion } = JSON.parse(readFileSync(statePath, "utf8"));
  if (pin.scope !== "test" || checkpoint !== checkpointDigest(pin) || !recipientVersion) throw new Error("Invalid pilot state.");
  const bundle = readFileSync(".next/azure-probe.mjs");
  const encoded = brotliCompressSync(bundle).toString("base64");
  if (encoded.length > 14000) throw new Error("Review the increased bundle size before deployment.");
  console.log(deploy(".next/azure-container.json", "student-vault-container", {
    activeId: { value: "test" },
    testProposal: { value: JSON.stringify(pin) },
    testEnvelope: { value: envelope },
    bundleDigest: { value: createHash("sha256").update(bundle).digest("hex") },
    serviceBundle: { value: { PART000: encoded } },
  }, "hostname"));
} else if (operation === "approve" && /^dpl_[a-zA-Z0-9]+$/.test(deploymentId ?? "")) {
  const { pin, checkpoint, recipientVersion } = JSON.parse(readFileSync(statePath, "utf8"));
  if (pin.scope !== "test" || checkpoint !== checkpointDigest(pin) || !recipientVersion) throw new Error("Invalid pilot state.");
  provision("pilot-approval", JSON.stringify({ deploymentId, generation: pin.generation, checkpoint, recipientVersion }));
  console.log("Approved test preview", deploymentId);
} else {
  throw new Error("Expected init, deploy or approve <preview deployment ID>.");
}
