import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { verifySnapshot } from "../../scripts/verify-npm-offline.mjs";

it("verifies offline registry signatures and rejects modified artifacts or bundle substitutions", () => {
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  const signatures = JSON.parse(readFileSync("scripts/npm-signatures.json", "utf8"));
  const check = () => verifySnapshot(lock, signatures);
  expect(check().archives + check().bundled).toBe(Object.keys(lock.packages).length - 1);
  const pkg = lock.packages["node_modules/next"];
  const saved = { ...pkg };
  pkg.integrity = "sha512-" + Buffer.alloc(64).toString("base64");
  expect(check).toThrow(/Unverified/);
  Object.assign(pkg, saved, { resolved: "https://example.invalid/test.tgz" });
  expect(check).toThrow(/Unverified/);
  Object.assign(pkg, saved);
  lock.packages["node_modules/@tailwindcss/oxide-wasm32-wasi/node_modules/tslib"].version = "0.0.0";
  expect(check).toThrow(/bundled/);
});
