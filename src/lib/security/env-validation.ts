import { isEmailDeliveryConfigured } from "../email-config";
import { isSupabaseConfigured } from "../config";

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

export function readVaultKeys(): Map<string, string | undefined> {
  const raw = process.env.VAULT_ENCRYPTION_KEYS;
  if (raw === undefined) return new Map([[getActiveKeyId(), readSecret("VAULT_ENCRYPTION_KEY")]]);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("Invalid VAULT_ENCRYPTION_KEYS JSON."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid vault key ring.");
  const keys = new Map<string, string>();
  for (const [id, key] of Object.entries(parsed)) {
    if (!id || typeof key !== "string" || !/^[0-9a-f]{64}$/i.test(key) || new Set(key.toLowerCase()).size < 8) {
      throw new Error("Invalid vault key ring entry.");
    }
    keys.set(id, key);
  }
  if (!keys.has(getActiveKeyId())) throw new Error("Active vault key is missing from the ring.");
  return keys;
}

export function assertSecurityConfig() {
  if (process.env.NODE_ENV === "production") {
    readSecret("CRON_SECRET");
    const url = URL.parse(process.env.NEXT_PUBLIC_APP_URL ?? "");
    if (!url || url.protocol !== "https:" || url.username || url.password) {
      throw new Error("NEXT_PUBLIC_APP_URL must be an HTTPS URL without credentials.");
    }
    if (!isSupabaseConfigured() && !isEmailDeliveryConfigured()) {
      throw new Error("Configure SMTP or Resend for local production email delivery.");
    }
  }
  readVaultKeys();
  readSecret("AUTH_SESSION_SECRET");
}
