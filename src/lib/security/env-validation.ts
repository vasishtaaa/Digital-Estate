import { isEmailDeliveryConfigured } from "../email-config";
import { getAppUrl, isSupabaseConfigured } from "../config";
import { openVaultRing, parseVaultRing } from "./vault-envelope";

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

let opened: { envelope: string; recipient: string; json: string } | undefined;

function configuredRing() {
  const envelope = process.env.VAULT_SEALED_RING;
  const recipient = process.env.VAULT_MLKEM_PRIVATE_KEY;
  if (process.env.VAULT_REQUIRE_SEALED !== undefined && process.env.VAULT_REQUIRE_SEALED !== "true") {
    throw new Error("VAULT_REQUIRE_SEALED must be true or unset.");
  }
  if (envelope === undefined && recipient === undefined && !process.env.VAULT_REQUIRE_SEALED) {
    opened = undefined;
    return process.env.VAULT_ENCRYPTION_KEYS;
  }
  if (!envelope || !recipient || process.env.VAULT_ENCRYPTION_KEY !== undefined || process.env.VAULT_ENCRYPTION_KEYS !== undefined) {
    throw new Error("Configure both sealed vault variables and remove plaintext vault keys.");
  }
  if (opened?.envelope !== envelope || opened.recipient !== recipient) {
    opened = { envelope, recipient, json: openVaultRing(envelope, recipient) };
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
