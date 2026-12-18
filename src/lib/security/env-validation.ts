import { isEmailDeliveryConfigured } from "../email-config";
import { getAppUrl, isSupabaseConfigured } from "../config";
import { checkpointDigest, openApprovedRing, parseVaultRing } from "./vault-envelope";
import { readCheckpoint } from "./vault-checkpoint";
import { approvedVault, type VaultRelease } from "./vault-policy";

export function readSecret(name: "AUTH_SESSION_SECRET" | "VAULT_ENCRYPTION_KEY" | "CRON_SECRET") {
  const value = process.env[name]?.trim();
  const development = process.env.NODE_ENV === "test" || process.env.NODE_ENV === "development";
  if (!value && development) return undefined;
  if (!value || value.length < 32 || new Set(value).size < 8 ||
      /replace-with|changeme|change-me|example|your-|xxxx/i.test(value) ||
      (name === "VAULT_ENCRYPTION_KEY" && !/^[0-9a-f]{64}$/i.test(value))) {
    throw new Error(`Invalid or missing ${name}. Generate an independent random 32-byte secret.`);
  }
  return value;
}

export function getActiveKeyId(): string {
  return process.env.VAULT_ENCRYPTION_KEY_ID?.trim() || "v1-local-master";
}

let opened: { envelope: string; recipient: string; approval: VaultRelease; context: string; json: string } | undefined;

function configuredRing() {
  const envelope = process.env.VAULT_SEALED_RING;
  const recipient = process.env.VAULT_MLKEM_PRIVATE_KEY;
  if (process.env.VAULT_REQUIRE_SEALED !== undefined && process.env.VAULT_REQUIRE_SEALED !== "true") {
    throw new Error("VAULT_REQUIRE_SEALED must be true or unset.");
  }
  const approval = approvedVault();
  const generation = process.env.VAULT_GENERATION;
  const scope = process.env.VERCEL_ENV || process.env.NODE_ENV || "unknown";
  if (!process.env.VAULT_REQUIRE_SEALED) {
    opened = undefined;
    if (envelope !== undefined || recipient !== undefined || generation !== undefined || approval || readCheckpoint() !== null) {
      throw new Error("Sealed configuration requires explicit VAULT_REQUIRE_SEALED=true.");
    }
    return process.env.VAULT_ENCRYPTION_KEYS;
  }
  if (!envelope || !recipient || process.env.VAULT_ENCRYPTION_KEY !== undefined || process.env.VAULT_ENCRYPTION_KEYS !== undefined) {
    throw new Error("Configure both sealed vault variables and remove plaintext vault keys.");
  }
  if (!approval) throw new Error("No approved sealed vault release.");
  // This build cannot authorize a production release, even with a matching pin.
  if (scope === "production" || approval.scope === "production") {
    opened = undefined;
    throw new Error("Production sealed vault activation is on hold.");
  }
  if (readCheckpoint() !== checkpointDigest(approval)) {
    opened = undefined;
    throw new Error("Missing or mismatched vault release checkpoint.");
  }
  const active = getActiveKeyId();
  const context = JSON.stringify([scope, generation, active]);
  if (opened?.envelope !== envelope || opened.recipient !== recipient ||
      opened.approval !== approval || opened.context !== context) {
    opened = undefined;
    const json = openApprovedRing(envelope, recipient, active, scope, generation, approval);
    opened = { envelope, recipient, approval, context, json };
  }
  return opened.json;
}

export function readVaultKeys(): Map<string, string | undefined> {
  const raw = configuredRing();
  if (raw === undefined) return new Map([[getActiveKeyId(), readSecret("VAULT_ENCRYPTION_KEY")]]);
  return parseVaultRing(raw, getActiveKeyId());
}

export function assertSecurityConfig() {
  if (process.env.NODE_ENV === "production") {
    if (process.env.VERCEL_ENV !== "preview" || process.env.CRON_SECRET?.trim()) {
      readSecret("CRON_SECRET");
    }
    getAppUrl();
    if (!isSupabaseConfigured() && !isEmailDeliveryConfigured()) {
      throw new Error("Configure SMTP or Resend for local production email delivery.");
    }
  }
  readVaultKeys();
  readSecret("AUTH_SESSION_SECRET");
}
