import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { checkpointDigest } from "@/lib/security/vault-envelope";
import type { VaultRelease } from "@/lib/security/vault-policy";

it("requires the latest reviewed image and checkpoint even after a restored mount", () => {
  const root = mkdtempSync(join(tmpdir(), "de-custodian-"));
  const dir = join(root, "public");
  const file = join(dir, "vault-release.sha256");
  const proposal = join(root, "proposal.json");
  const one: VaultRelease = { scope: "test", generation: 1, digest: "1".repeat(64), retained: [["a", "a".repeat(64)]] };
  const two = { ...one, generation: 2, digest: "2".repeat(64) };
  const old = "sha256:" + "3".repeat(64);
  const next = "sha256:" + "4".repeat(64);
  function run(action: string, pin: VaultRelease, image: string, expected = checkpointDigest(pin)) {
    const args = ["scripts/vault-custodian.mjs", action, root, expected, image];
    if (action === "advance" || action === "bootstrap") {
      writeFileSync(proposal, JSON.stringify(pin));
      args.push(proposal);
    }
    return spawnSync(process.execPath, args, { encoding: "utf8", env: { NODE_ENV: "test", SystemRoot: process.env.SystemRoot } }).status;
  }
  try {
    mkdirSync(dir);
    expect(run("check", one, old)).toBe(1);
    expect(run("bootstrap", { ...one, scope: "production" }, old)).toBe(1);
    expect(run("bootstrap", one, old, checkpointDigest(two))).toBe(1);
    expect(run("bootstrap", one, old)).toBe(0);
    expect(run("bootstrap", one, old)).toBe(1);
    expect(run("check", one, old)).toBe(0);
    expect(run("advance", { ...two, generation: 3 }, next)).toBe(1);
    expect(run("advance", { ...two, retained: [["a", "b".repeat(64)]] }, next)).toBe(1);
    expect(run("advance", two, old)).toBe(1);
    expect(run("advance", two, next)).toBe(0);
    expect(run("check", two, old)).toBe(1);
    expect(run("check", one, old)).toBe(1);
    expect(run("advance", one, old)).toBe(1);
    writeFileSync(file, checkpointDigest(one) + "\n");
    expect(run("check", one, old)).toBe(1);
    expect(run("check", two, next)).toBe(1);
    expect(run("republish", one, old)).toBe(1);
    expect(run("republish", two, next)).toBe(0);
    expect(run("check", two, next)).toBe(0);
    expect(readFileSync(file, "utf8")).toBe(checkpointDigest(two) + "\n");

    // A failed publish must leave both old and new deployments blocked.
    const three = { ...two, generation: 3, digest: "5".repeat(64) };
    const latest = "sha256:" + "6".repeat(64);
    writeFileSync(file + ".pending", "interrupted");
    expect(run("advance", three, latest)).toBe(1);
    expect(run("check", two, next)).toBe(1);
    expect(run("check", three, latest)).toBe(1);
    rmSync(file + ".pending");
    expect(run("republish", two, next)).toBe(1);
    expect(run("republish", three, latest)).toBe(0);
    expect(run("check", three, latest)).toBe(0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 30000);
