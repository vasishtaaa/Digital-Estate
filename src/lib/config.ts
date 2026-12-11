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

function productionOrigin(value: string | undefined, name: string): string {
  const url = URL.parse(value ?? "");
  const host = url?.hostname.toLowerCase().replace(/\.$/, "");
  if (!url || !host || url.protocol !== "https:" || url.username || url.password ||
      host === "localhost" || host.endsWith(".localhost") || host.startsWith("127.") ||
      host === "[::1]" || host === "0.0.0.0" || url.pathname !== "/" || url.search || url.hash) {
    throw new Error(name + " must identify a public HTTPS origin.");
  }
  return url.origin;
}

export function getAppUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (process.env.VERCEL_ENV === "preview") {
    const previewHost = process.env.VERCEL_URL?.trim();
    return productionOrigin(previewHost ? `https://${previewHost}` : configured, "Vercel preview origin");
  }
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
    const origin = productionOrigin(configured, "NEXT_PUBLIC_APP_URL");
    const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
    return vercelHost ? productionOrigin("https://" + vercelHost, "VERCEL_PROJECT_PRODUCTION_URL") : origin;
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
