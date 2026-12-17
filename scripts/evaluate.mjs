import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Keep disposable evaluation keys stable across container restarts.
mkdirSync(".digitalestate", { recursive: true });
for (const name of ["AUTH_SESSION_SECRET", "VAULT_ENCRYPTION_KEY"]) {
  const path = ".digitalestate/" + name;
  try {
    writeFileSync(path, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  process.env[name] = readFileSync(path, "utf8");
}
process.env.ENABLE_DEMO_MODE = "true";
