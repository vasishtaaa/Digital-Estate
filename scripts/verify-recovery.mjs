import recovery from "../build/verify-recovery.cjs";

const [mode, expected, ...extra] = process.argv.slice(2);
const capture = mode === "--inventory" && expected === undefined;
if (!capture && (mode !== "--expect" || !/^[a-f0-9]{64}$/.test(expected ?? "") || extra.length)) {
  console.error("Use --inventory on the source or --expect <trusted-sha256> on the restore.");
  process.exitCode = 1;
} else {
  try {
    const result = await recovery.verifyRecovery(expected);
    console.log(capture ? "Source inventory captured." : "Restored inventory verified.", result);
  } catch {
    console.error("Recovery check failed. Retain all keys and backups.");
    process.exitCode = 1;
  }
}
