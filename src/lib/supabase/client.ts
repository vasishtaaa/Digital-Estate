import { createBrowserClient } from "@supabase/ssr";
import { supabaseProjectUrl } from "./url";

export function createSupabaseBrowserClient() {
  const url = supabaseProjectUrl();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase browser credentials are not configured.");
  }
  return createBrowserClient(url, key);
}
