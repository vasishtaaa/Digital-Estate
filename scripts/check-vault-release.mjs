// Run from the custodian's trusted checkout, never from a candidate build.
// Does not install checkpoints or change the application's approval policy.
import { readFileSync } from "node:fs";
import { checkpointDigest } from "../src/lib/security/vault-envelope.ts";
import { readPin, requireSuccessor } from "./vault-release-validation.mjs";

try {
  const [priorPath, checkpointPath, candidatePath, ...extra] = process.argv.slice(2);
  if (extra.length) throw new Error();
  const prior = readPin(priorPath);
  const checkpoint = readFileSync(checkpointPath, "utf8").trim();
  const next = readPin(candidatePath);
  requireSuccessor(prior, checkpoint, next);
  console.log("Successor verified. Candidate checkpoint", checkpointDigest(next));
} catch {
  console.error("Release transition rejected. Supply trusted prior pin, protected checkpoint and proposed successor.");
  process.exitCode = 1;
}
