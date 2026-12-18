// Independent release pin. Never load this from the envelope's configuration channel.
export type VaultRelease = {
  scope: string;
  generation: number;
  digest: string;
  retained: readonly (readonly [string, string])[];
};

export function approvedVault(): VaultRelease | null {
  // Security hold. No environment is approved for sealed keys.
  return null;
}
