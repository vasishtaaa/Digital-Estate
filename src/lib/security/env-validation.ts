import { isSupabaseConfigured } from "@/lib/config";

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

export function assertSecurityConfig() {
  if (process.env.NODE_ENV === "production") {
    readSecret("CRON_SECRET");
    const url = URL.parse(process.env.NEXT_PUBLIC_APP_URL ?? "");
    if (!url || url.protocol !== "https:" || url.username || url.password) {
      throw new Error("NEXT_PUBLIC_APP_URL must be an HTTPS URL without credentials.");
    }
    if (!isSupabaseConfigured() && (process.env.EMAIL_PROVIDER?.trim().toLowerCase() !== "resend"
        || !process.env.RESEND_API_KEY?.trim())) {
      throw new Error("Configure Resend for local production email delivery.");
    }
  }
  readSecret("VAULT_ENCRYPTION_KEY");
  readSecret("AUTH_SESSION_SECRET");
}
