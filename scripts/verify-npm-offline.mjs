import { createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

// Public npm registry keys from the locally installed Corepack distribution.
// The retired key is allowed only to verify this historical signature snapshot.
const keys = new Map([
  ["SHA256:DhQ8wR5APBvFHLF/+Tc+AYvPOdTpcIDqOhxsBHRwC7U", "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEY6Ya7W++7aUPzvMTrezH6Ycx3c+HOKYCcNGybJZSCJq/fd7Qa8uuAKtdIkUQtQiEKERhAmE5lMMJhP8OkDOa2g=="],
  ["SHA256:jl3bwswu80PjjokCgh0o2w5c2U4LhQAE57gj9cz1kzA", "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE1Olb3zMAFFxXKHiIkQO5cJ3Yhl5i6UPp+IhuteBJbuHcA5UogKo0EWtlWwW6KSaKoTNEYL7JlCQiVnkhBktUgg=="],
].map(([id, key]) => [id, createPublicKey({ key: Buffer.from(key, "base64"), type: "spki", format: "der" })]));

export function verifySnapshot(lock, signatures) {
  const seen = new Set();
  const contents = new Set(["@emnapi/core@1.11.3", "@emnapi/runtime@1.11.3",
    "@emnapi/wasi-threads@1.2.3", "@napi-rs/wasm-runtime@1.2.2", "@tybys/wasm-util@0.10.3", "tslib@2.8.1"]);
  let archives = 0, bundled = 0, historical = 0;
  if (lock.lockfileVersion !== 3) throw new Error("Unexpected lockfile format.");
  for (const [path, pkg] of Object.entries(lock.packages)) {
    if (!path) continue;
    const name = path.split("node_modules/").pop();
    const label = name + "@" + pkg.version;
    if (pkg.inBundle) {
      const parent = path.slice(0, path.lastIndexOf("/node_modules/"));
      if (parent !== "node_modules/@tailwindcss/oxide-wasm32-wasi" ||
          lock.packages[parent]?.version !== "4.3.5" || !contents.delete(label) ||
          pkg.resolved || pkg.link) throw new Error("Invalid bundled dependency.");
      bundled++;
      continue;
    }
    const [id, signature] = signatures[label] ?? [];
    const key = keys.get(id);
    const url = "https://registry.npmjs.org/" + name + "/-/" + name.split("/").pop() + "-" + pkg.version + ".tgz";
    if (!key || pkg.link || pkg.resolved !== url || !/^sha512-[A-Za-z0-9+/]{86}==$/.test(pkg.integrity) ||
        !verify("sha256", Buffer.from(label + ":" + pkg.integrity), key, Buffer.from(signature, "base64"))) {
      throw new Error("Unverified registry package " + label);
    }
    if (id.startsWith("SHA256:jl3")) historical++;
    seen.add(label);
    archives++;
  }
  if (!archives || contents.size || seen.size !== Object.keys(signatures).length) throw new Error("Signature snapshot mismatch.");
  return { archives, bundled, historical, distinct: seen.size };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  console.log("Verified offline registry signatures", verifySnapshot(json("../package-lock.json"), json("./npm-signatures.json")));
}
