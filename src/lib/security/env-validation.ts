import { isEmailDeliveryConfigured } from "../email-config";
import { getAppUrl, isSupabaseConfigured } from "../config";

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

export function parseVaultRing(raw: string, activeId: string): Map<string, string> {
  if (Buffer.byteLength(raw) > 65536) throw new Error("Oversized vault key ring.");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("Invalid vault key ring JSON."); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid vault key ring.");
  const keys = new Map<string, string>();
  for (const [id, key] of Object.entries(parsed)) {
    if (!id || id.trim() !== id || id.includes("\0") || Buffer.from(id).toString() !== id ||
        Buffer.byteLength(id) > 128 || keys.size >= 128 ||
        typeof key !== "string" || !/^[0-9a-f]{64}$/i.test(key) || new Set(key.toLowerCase()).size < 8) {
      throw new Error("Invalid vault key ring entry.");
    }
    keys.set(id, key.toLowerCase());
  }
  // A validated flat string map has exactly one structural colon per decoded ID.
  // Count before accepting JSON.parse's last-wins result, including escaped aliases.
  const separators = raw.replace(/"(?:[^"\\]|\\.)*"/g, "").match(/:/g);
  if ((separators?.length ?? 0) !== keys.size) throw new Error("Duplicate vault key ring ID.");
  if (!keys.has(activeId)) throw new Error("Active vault key is missing from the ring.");
  return keys;
}

export function readVaultKeys(): Map<string, string | undefined> {
  const raw = process.env.VAULT_ENCRYPTION_KEYS;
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
