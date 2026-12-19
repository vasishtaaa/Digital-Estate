import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { checkpointDigest, openApprovedRing, releaseDigest, retainedKeys } from "@/lib/security/vault-envelope";

it("requires trusted recipient and source, verifies offline recovery and produces an inert proposal", () => {
  const root = mkdtempSync(join(tmpdir(), "de-pqc-test-"));
  const recovery = join(root, "recovery");
  const sealed = join(root, "sealed");
  const output = join(root, "review");
  const privateFile = join(recovery, "VAULT_MLKEM_PRIVATE_KEY");
  const envelopeFile = join(sealed, "VAULT_SEALED_RING");
  const env: NodeJS.ProcessEnv = { NODE_ENV: "test", SystemRoot: process.env.SystemRoot, VAULT_ENCRYPTION_KEY_ID: "a" };
  function run(...args: string[]) {
    return spawnSync(process.execPath, ["scripts/seal-vault.mjs", ...args], { env, encoding: "utf8" });
  }
  try {
    const pair = run("keygen", recovery);
    expect(pair.status).toBe(0);
    const source = randomBytes(32).toString("hex");
    env.VAULT_ENCRYPTION_KEY = source;
    const seal = () => run("seal", join(recovery, "recipient.pem"), sealed);
    env.VAULT_RECIPIENT_SHA256 = "0".repeat(64);
    expect(seal().stderr).toContain("Recipient does not match");
    env.VAULT_RECIPIENT_SHA256 = pair.stdout.match(/[a-f0-9]{64}/)?.[0];
    expect(seal().status).toBe(0);
    const verify = () => run("verify", privateFile, envelopeFile);
    delete env.VAULT_ENCRYPTION_KEY;
    expect(verify().status).toBe(1);
    env.VAULT_ENCRYPTION_KEY = randomBytes(32).toString("hex");
    expect(verify().stderr).toContain("differ");
    env.VAULT_ENCRYPTION_KEY = source;
    expect(verify().status).toBe(0);
    const proposal = run("propose", privateFile, envelopeFile, "test", output);
    expect(proposal.status).toBe(0);
    const pin = JSON.parse(readFileSync(join(output, "proposal.json"), "utf8"));
    expect(readFileSync(join(output, "candidate.sha256"), "utf8")).toBe(checkpointDigest(pin));
    const successor = join(root, "successor.json");
    const transition = (candidate: typeof pin) => {
      writeFileSync(successor, JSON.stringify(candidate));
      return spawnSync(process.execPath, ["scripts/check-vault-release.mjs", join(output, "proposal.json"),
        join(output, "candidate.sha256"), successor], { env: { NODE_ENV: "test", SystemRoot: process.env.SystemRoot }, encoding: "utf8" });
    };
    // Rehearse the second generation without installing an approval or checkpoint.
    const rotated = join(root, "rotated");
    const ring = { a: source, b: randomBytes(32).toString("hex") };
    delete env.VAULT_ENCRYPTION_KEY;
    env.VAULT_ENCRYPTION_KEYS = JSON.stringify(ring);
    env.VAULT_ENCRYPTION_KEY_ID = "b";
    expect(run("seal", join(recovery, "recipient.pem"), rotated).status).toBe(0);
    const rotatedFile = join(rotated, "VAULT_SEALED_RING");
    expect(run("verify", privateFile, rotatedFile).status).toBe(0);
    const rotatedEnvelope = readFileSync(rotatedFile, "utf8");
    const next = {
      scope: "test" as const,
      generation: 2,
      retained: retainedKeys(new Map(Object.entries(ring)), pin),
      digest: releaseDigest("test", 2, "b", env.VAULT_RECIPIENT_SHA256!, rotatedEnvelope),
    };
    expect(transition(next).stdout).toContain(checkpointDigest(next));
    for (const invalid of [pin, { ...next, generation: 3 }, { ...next, scope: "preview" },
      { ...next, retained: [["a", "0".repeat(64)]] }]) {
      expect(transition(invalid).status).toBe(1);
    }
    const secret = readFileSync(privateFile, "utf8");
    const recovered = JSON.parse(openApprovedRing(rotatedEnvelope, secret, "b", "test", "2", next));
    expect(recovered.a === ring.a && recovered.b === ring.b).toBe(true);
    const envelope = readFileSync(envelopeFile, "utf8");
    const json = openApprovedRing(envelope, secret, "a", "test", "1", pin);
    expect(JSON.parse(json).a === source).toBe(true);
    expect(() => openApprovedRing(envelope, secret, "a", "production", "1", pin)).toThrow();
    for (const value of [source, secret, envelope]) {
      expect((proposal.stdout + proposal.stderr + JSON.stringify(pin)).includes(value)).toBe(false);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
