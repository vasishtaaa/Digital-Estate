// Run from the custodian's trusted checkout, never from a candidate build.
// Does not install checkpoints or change the application's approval policy.
import { readFileSync } from "node:fs";
import { checkpointDigest } from "../src/lib/security/vault-envelope.ts";

function readPin(file) {
  const pin = JSON.parse(readFileSync(file, "utf8"));
  if (!pin || !["test", "development", "preview", "production"].includes(pin.scope) ||
      !Number.isSafeInteger(pin.generation) || pin.generation < 1 ||
      typeof pin.digest !== "string" || !/^[a-f0-9]{64}$/.test(pin.digest) ||
      !Array.isArray(pin.retained) || !pin.retained.length || pin.retained.length > 128) throw new Error();
  const ids = new Set();
  for (const entry of pin.retained) {
    if (!Array.isArray(entry) || entry.length !== 2) throw new Error();
    const [id, hash] = entry;
    if (typeof id !== "string" || !id || id.includes("\0") || id.trim() !== id ||
        Buffer.from(id).toString() !== id || Buffer.byteLength(id) > 128 || ids.has(id) ||
        typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) throw new Error();
    ids.add(id);
  }
  return pin;
}

try {
  const [priorPath, checkpointPath, candidatePath, ...extra] = process.argv.slice(2);
  if (extra.length) throw new Error();
  const prior = readPin(priorPath);
  const checkpoint = readFileSync(checkpointPath, "utf8").trim();
  const next = readPin(candidatePath);
  if (checkpointDigest(prior) !== checkpoint || next.scope !== prior.scope ||
      next.generation !== prior.generation + 1 || next.digest === prior.digest) throw new Error();
  const retained = new Map(next.retained);
  for (const [id, hash] of prior.retained) if (retained.get(id) !== hash) throw new Error();
  console.log("Successor verified. Candidate checkpoint", checkpointDigest(next));
} catch {
  console.error("Release transition rejected. Supply trusted prior pin, protected checkpoint and proposed successor.");
  process.exitCode = 1;
}
