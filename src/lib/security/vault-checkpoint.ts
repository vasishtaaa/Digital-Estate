import { accessSync, closeSync, constants, fstatSync, lstatSync, openSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

function requireProtected(path: string) {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink() || (process.platform !== "win32" && (stat.uid !== 0 || (stat.mode & 0o022)))) {
    throw new Error("Untrusted checkpoint ownership or permissions.");
  }
  try {
    accessSync(path, constants.W_OK);
  } catch (error) {
    if (["EACCES", "EPERM", "EROFS"].includes((error as NodeJS.ErrnoException).code ?? "")) return;
    throw error;
  }
  throw new Error("Checkpoint must be read-only to the application.");
}

// Provisioned read-only by the release custodian, outside the app, backups and
// environment. A build rollback must never restore or lower this checkpoint.
export function readCheckpoint(): string | null {
  const path = process.platform === "win32"
    ? "C:/ProgramData/DigitalEstate/vault-release.sha256"
    : "/etc/digitalestate/vault-release.sha256";
  try {
    const entry = lstatSync(/* turbopackIgnore: true */ path);
    if (!entry.isFile() || entry.size < 64 || entry.size > 66) throw new Error("Invalid checkpoint file.");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new Error("Cannot read vault release checkpoint.");
  }
  requireProtected(dirname(path));
  requireProtected(path);
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 66) throw new Error("Invalid checkpoint file.");
    const value = readFileSync(fd, "utf8");
    if (!/^[a-f0-9]{64}(?:\r?\n)?$/.test(value)) throw new Error("Malformed vault checkpoint.");
    return value.trim();
  } finally {
    closeSync(fd);
  }
}
