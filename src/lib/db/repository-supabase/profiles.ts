import { mapProfile } from "../mappers";
import type { Profile } from "@/types/database";
import { admin, unwrap } from "./shared";

export const profiles = {
  async stageMfa(id: string, secret: string) {
    const { data, error } = await admin().from("profiles").update({ mfa_pending_secret_encrypted: secret })
      .eq("id", id).eq("mfa_enabled", false).select("id").maybeSingle();
    if (error) throw error;
    return !!data;
  },
  async consumeMfaStep(id: string, secret: string, step: number, action: "enable" | "login" | "disable") {
    const enabling = action === "enable";
    const { data, error } = await admin().from("profiles").update({
      mfa_last_used_step: step, mfa_enabled: action !== "disable",
      mfa_secret_encrypted: action === "disable" ? null : secret,
      mfa_pending_secret_encrypted: null, failed_login_attempts: 0, locked_until: null,
    }).eq("id", id).eq("mfa_enabled", !enabling)
      .eq(enabling ? "mfa_pending_secret_encrypted" : "mfa_secret_encrypted", secret)
      .or(`mfa_last_used_step.is.null,mfa_last_used_step.lt.${step}`).select("id").maybeSingle();
    if (error) throw error;
    return !!data;
  },
  async getProfileById(id: string): Promise<Profile | null> {
    const { data } = await admin().from("profiles").select("*").eq("id", id).maybeSingle();
    return data ? mapProfile(data) : null;
  },
  async getProfileByEmail(email: string): Promise<Profile | null> {
    const { data } = await admin()
      .from("profiles")
      .select("*")
      .eq("email", email.toLowerCase())
      .maybeSingle();
    return data ? mapProfile(data) : null;
  },
  async listProfiles(): Promise<Profile[]> {
    const { data } = await admin()
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapProfile);
  },
  async createProfile(input: {
    id: string;
    email: string;
    full_name: string;
    preferred_name?: string | null;
    phone?: string | null;
    platform_role?: "user" | "admin";
    email_verified?: boolean;
    is_demo_account?: boolean;
  }): Promise<Profile> {
    const { data, error } = await admin()
      .from("profiles")
      .insert({
        id: input.id,
        email: input.email.toLowerCase(),
        full_name: input.full_name,
        preferred_name: input.preferred_name ?? null,
        phone: input.phone ?? null,
        platform_role: input.platform_role ?? "user",
        email_verified: input.email_verified ?? false,
        is_demo_account: input.is_demo_account ?? false,
      })
      .select("*")
      .single();
    return mapProfile(unwrap(data, error, "Failed to create profile"));
  },
  async updateProfile(
    id: string,
    patch: Partial<{
      full_name: string;
      preferred_name: string | null;
      phone: string | null;
      account_status: "active" | "suspended" | "locked";
      email_verified: boolean;
      failed_login_attempts: number;
      locked_until: string | null;
    }>
  ): Promise<Profile | null> {
    const { data, error } = await admin()
      .from("profiles")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapProfile(data) : null;
  },
};
