// Run only from an independently reviewed checkout, outside the app container.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { checkpointDigest } from "../src/lib/security/vault-envelope.ts";
import { readPin, requireSuccessor } from "./vault-release-validation.mjs";

function run([action, root, expected, image, proposal, ...extra]) {
  const writing = action === "bootstrap" || action === "advance";
  if ((!writing && action !== "check" && action !== "republish") ||
      !root || !/^[a-f0-9]{64}$/.test(expected ?? "") ||
      !/^sha256:[a-f0-9]{64}$/.test(image ?? "") || writing !== Boolean(proposal) || extra.length) {
    throw new Error("Invalid custodian arguments.");
  }
  const ledger = join(root, "history.sqlite");
  const checkpoint = join(root, "public", "vault-release.sha256");
  const first = action === "bootstrap";
  if (first === existsSync(ledger) || (first && existsSync(checkpoint))) throw new Error();
  const pin = writing ? readPin(proposal) : null;
  if (pin && (pin.scope !== "test" || checkpointDigest(pin) !== expected ||
      (first && pin.generation !== 1))) throw new Error();

  // Serialize both decisions and publication. A committed but unpublished
  // generation blocks admission until the custodian republishes that same head.
  const db = new DatabaseSync(ledger, { readOnly: action === "check" });
  try {
    db.exec(action === "check" ? "BEGIN" : "BEGIN IMMEDIATE");
    if (first) db.exec(`CREATE TABLE releases (
      generation INTEGER PRIMARY KEY, image TEXT UNIQUE NOT NULL,
      checkpoint TEXT UNIQUE NOT NULL, pin TEXT NOT NULL
    ) STRICT`);
    const head = db.prepare("SELECT * FROM releases ORDER BY generation DESC LIMIT 1");
    const current = head.get();
    if (!first) {
      const previous = JSON.parse(current.pin);
      if (previous.scope !== "test" || current.generation !== previous.generation ||
          checkpointDigest(previous) !== current.checkpoint) throw new Error();
      if (action !== "republish" && readFileSync(checkpoint, "utf8") !== current.checkpoint + "\n") throw new Error();
      if (pin) requireSuccessor(previous, current.checkpoint, pin);
      else if (current.image !== image || current.checkpoint !== expected) throw new Error();
    }
    if (pin) {
      db.prepare("INSERT INTO releases VALUES (?, ?, ?, ?)").run(pin.generation, image, expected, JSON.stringify(pin));
      db.exec("COMMIT");
      db.exec("BEGIN IMMEDIATE");
    }
    const latest = head.get();
    if (latest.checkpoint !== expected || latest.image !== image) throw new Error();
    if (action !== "check") {
      const temp = checkpoint + ".pending";
      writeFileSync(temp, expected + "\n", { mode: 0o644, flag: "wx", flush: true });
      renameSync(temp, checkpoint);
    }
    db.exec("COMMIT");
    console.log("Test release", latest.generation, action, "verified. Production remains disabled.");
  } finally {
    db.close();
  }
}

try {
  run(process.argv.slice(2));
} catch {
  console.error("Custodian refused the operation. Check the independent review, history and published checkpoint.");
  process.exitCode = 1;
}
