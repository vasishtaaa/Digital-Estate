import { isSupabaseConfigured } from "@/lib/config";
import { localRepo } from "./repository-local";
import { supabaseRepo } from "./repository-supabase";

export function getDbRepo() {
  return isSupabaseConfigured() ? supabaseRepo : localRepo;
}

export { localRepo };
