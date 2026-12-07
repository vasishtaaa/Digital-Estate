export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(
    url &&
      anon &&
      service &&
      url.startsWith("https://") &&
      !url.includes("replace-with")
  );
}

export function isDemoModeEnabled(): boolean {
  if (process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test") {
    return false;
  }
  return process.env.ENABLE_DEMO_MODE === "true" && !isSupabaseConfigured();
}

export function getAppUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (process.env.VERCEL_ENV === "production") {
    // A public QR must never point to a development machine.
    if (configured) {
      try {
        const url = new URL(configured);
        if (url.protocol === "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
          return url.origin;
        }
      } catch {
        // Use the verified production domain if the configuration is invalid.
      }
    }
    return "https://digital-estate-nu.vercel.app";
  }
  return configured?.replace(/\/+$/, "") || "http://localhost:3000";
}

export function getStorageBuckets() {
  return {
    vault: process.env.SUPABASE_VAULT_BUCKET?.trim() || "vault-files",
    evidence: process.env.SUPABASE_EVIDENCE_BUCKET?.trim() || "evidence-files",
    legacy: process.env.SUPABASE_LEGACY_BUCKET?.trim() || "legacy-attachments",
  };
}
