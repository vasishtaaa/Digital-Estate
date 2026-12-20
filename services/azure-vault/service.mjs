import { jwtVerify } from "jose";
import { checkpointDigest, openApprovedRing } from "../../src/lib/security/vault-envelope.ts";

export const issuer = "https://oidc.vercel.com/vast4";
const subject = "owner:vast4:project:digital-estate:environment:preview";

// Test scope only. No HTTP input can select a secret, key ID, envelope or release.
export function createProbe({ jwks, current, privateKey, pin, envelope, activeId }) {
  if (pin.scope !== "test" || !Number.isSafeInteger(pin.generation) || pin.generation < 1) {
    throw new Error("A test release is required.");
  }
  const digest = checkpointDigest(pin);
  return async function probe(token) {
    let identity;
    try {
      const { payload } = await jwtVerify(token, jwks, {
        issuer, subject, audience: "https://vercel.com/vast4", algorithms: ["RS256"],
        requiredClaims: ["exp", "iat", "deployment_id"],
      });
      if (payload.owner_id !== "team_3r5VZSHVCc94A2T1eXnCoHfR" ||
          payload.project_id !== "prj_pCmFIMHZpDWcDEj1eiObRTy0ujJh" ||
          payload.environment !== "preview" || typeof payload.deployment_id !== "string" ||
          !/^dpl_[a-zA-Z0-9]+$/.test(payload.deployment_id)) return 403;
      identity = payload.deployment_id;
    } catch {
      return 401;
    }
    try {
      const matches = approval => approval.deploymentId === identity &&
        approval.checkpoint === digest && approval.generation === pin.generation;
      const before = await current();
      if (!matches(before)) return 403;
      openApprovedRing(envelope, await privateKey(before), activeId, "test", String(pin.generation), pin);
      // Do not report success if the custodian advanced during the operation.
      const after = await current();
      return matches(after) && before.version === after.version ? 204 : 403;
    } catch {
      return 503;
    }
  };
}
