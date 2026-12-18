import type { KeyObject } from "node:crypto";
import { vi } from "vitest";
import * as policy from "@/lib/security/vault-policy";
import * as checkpoint from "@/lib/security/vault-checkpoint";
import { checkpointDigest } from "@/lib/security/vault-envelope";
import { parseVaultRing, recipientFingerprint, releaseDigest, retainedKeys } from "@/lib/security/vault-envelope";

export function approveFixture(publicKey: KeyObject, ring: string, active: string, generation = 1) {
  const scope = "test";
  const digest = releaseDigest(scope, generation, active, recipientFingerprint(publicKey), process.env.VAULT_SEALED_RING!);
  const retained = retainedKeys(parseVaultRing(ring, active), policy.approvedVault());
  const pin = { scope, generation, digest, retained };
  vi.spyOn(policy, "approvedVault").mockReturnValue(pin);
  vi.spyOn(checkpoint, "readCheckpoint").mockReturnValue(checkpointDigest(pin));
  vi.stubEnv("VAULT_GENERATION", String(generation));
  vi.stubEnv("VERCEL_ENV", scope);
}
