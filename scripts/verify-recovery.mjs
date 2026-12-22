import recovery from "../build/verify-recovery.cjs";

const usage = "Use --inventory [--require-audit] on the source or --expect <trusted-sha256> [--require-audit] on the restore.";
const args = process.argv.slice(2);
let mode;
let expected;
let requireAudit = false;
let invalid = false;

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--require-audit" && !requireAudit) {
    requireAudit = true;
  } else if (arg === "--inventory" && !mode) {
    mode = "inventory";
  } else if (arg === "--expect" && !mode && i + 1 < args.length) {
    mode = "expect";
    expected = args[++i];
  } else {
    invalid = true;
    break;
  }
}

const valid = !invalid && (
  mode === "inventory" ||
  (mode === "expect" && /^[a-f0-9]{64}$/.test(expected ?? ""))
);

if (!valid) {
  console.error(usage);
  process.exitCode = 1;
} else {
  try {
    const result = await recovery.verifyRecovery(expected, requireAudit ? { requireAudit: true } : undefined);
    console.log(mode === "inventory" ? "Source inventory captured." : "Restored inventory verified.", result);
  } catch {
    console.error("Recovery check failed. Retain all keys and backups.");
    process.exitCode = 1;
  }
}
