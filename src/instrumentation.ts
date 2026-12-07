export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { assertSecurityConfig } = await import("@/lib/security/env-validation");
  assertSecurityConfig();
}
