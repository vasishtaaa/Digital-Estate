import type { AuditPosition } from "../api/audit-page";
import { summaryOrder, type SummaryRows, type SummaryRow } from "./beneficiary-summary";
import { Conflict, Forbidden, NotFound, Validation } from "@/lib/errors";
import { encryptMetadata } from "../security/asset-metadata";
import crypto from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  mapAccessGrant,
  mapAccessRequest,
  mapAsset,
  mapAssetFile,
  mapAssetPermission,
  mapAuditLog,
  mapBeneficiary,
  mapCheckinHistory,
  mapCheckinSettings,
  mapEmergencyCard,
  mapEstateFeatureRecord,
  mapEstate,
  mapInvitation,
  mapLegacyMessage,
  mapMisuseReport,
  mapNotification,
  mapProfile,
  mapVerificationEvidence,
  mapVerificationVote,
  mapVerifier,
} from "./mappers";
import type {
  AccessGrant,
  AccessRequest,
  Asset,
  AssetFile,
  AssetPermission,
  AuditLogEntry,
  Beneficiary,
  CheckinHistoryItem,
  CheckinConfiguration,
  CheckinSettings,
  EmergencyCard,
  EstateFeatureRecord,
  EstateFeatureRecordType,
  Estate,
  Invitation,
  LegacyMessage,
  MisuseReport,
  NotificationItem,
  Profile,
  TrustedVerifier,
  VerificationDecision,
  VerificationEvidence,
  VerificationVote,
} from "@/types/database";

const admin = () => createSupabaseAdminClient();

function workflowError(error: { code?: string } | null) {
  switch (error?.code) {
    case "PT400": return new Validation("Invalid workflow input.");
    case "PT403": return new Forbidden("Permission denied for this action.");
    case "PT404": return new NotFound("Record not found.");
    case "23505":
    case "PT409": return new Conflict("The record no longer permits this action.");
    default: return error ?? new Error("Missing workflow response.");
  }
}

function unwrap<T>(data: T | null, error: { message: string } | null, msg: string): T {
  if (error || data == null) {
    throw new Error(`${msg}: ${error?.message ?? "No data returned"}`);
  }
  return data;
}

export const supabaseRepo = {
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

  async getPrimaryEstateByOwner(ownerId: string): Promise<Estate | null> {
    const { data, error } = await admin().from("estates").select("*")
      .eq("owner_id", ownerId).eq("is_primary", true).maybeSingle();
    if (error) throw error;
    return data ? mapEstate(data) : null;
  },
  async listEstatesByOwner(ownerId: string): Promise<Estate[]> {
    const { data } = await admin()
      .from("estates")
      .select("*")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: true });
    return (data ?? []).map(mapEstate);
  },
  async listAllEstates(): Promise<Estate[]> {
    const { data } = await admin()
      .from("estates")
      .select("*")
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapEstate);
  },
  async getEstateById(id: string): Promise<Estate | null> {
    const { data } = await admin().from("estates").select("*").eq("id", id).maybeSingle();
    return data ? mapEstate(data) : null;
  },
  async createEstate(input: {
    id?: string;
    owner_id: string;
    name: string;
    description?: string;
    is_primary?: boolean;
    is_demo?: boolean;
  }): Promise<Estate> {
    const { data, error } = await admin()
      .from("estates")
      .insert({
        id: input.id ?? crypto.randomUUID(),
        owner_id: input.owner_id,
        name: input.name,
        description: input.description ?? "",
        is_primary: input.is_primary ?? false,
        is_demo: input.is_demo ?? false,
      })
      .select("*")
      .single();
    return mapEstate(unwrap(data, error, "Failed to create estate"));
  },
  async reserveStorage(id: string, bytes: number) {
    const { data, error } = await admin().rpc("reserve_storage", { estate: id, bytes });
    if (error) throw error;
    return data === true;
  },
  async releaseStorage(id: string, bytes: number) {
    const { error } = await admin().rpc("release_storage", { estate: id, bytes });
    if (error) throw error;
  },
  async updateEstate(
    id: string,
    patch: Partial<{
      name: string;
      description: string;
      status: Estate["status"];
      storage_used_bytes: number;
    }>
  ): Promise<Estate | null> {
    const { data, error } = await admin()
      .from("estates")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapEstate(data) : null;
  },

  async listAssetsByEstate(estateId: string): Promise<Asset[]> {
    const { data } = await admin()
      .from("assets")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapAsset);
  },
  async getAssetById(id: string): Promise<Asset | null> {
    const { data } = await admin().from("assets").select("*").eq("id", id).maybeSingle();
    return data ? mapAsset(data) : null;
  },
  async createAsset(
    input: Omit<Asset, "id" | "created_at" | "updated_at"> & { id?: string }
  ): Promise<Asset> {
    const id = input.id ?? crypto.randomUUID();
    const { data, error } = await admin()
      .from("assets")
      .insert({ ...input, ...encryptMetadata(input.estate_id, id, input), id, metadata_encrypted: true })
      .select("*")
      .single();
    return mapAsset(unwrap(data, error, "Failed to create asset"));
  },
  async updateAsset(
    id: string,
    patch: Partial<Omit<Asset, "id" | "estate_id" | "owner_id" | "created_at" | "updated_at">>
  ): Promise<Asset | null> {
    const prior = await admin().from("assets").select("*").eq("id", id).maybeSingle();
    if (prior.error) throw prior.error;
    if (!prior.data) return null;
    const estate = prior.data.estate_id;
    if (!prior.data.metadata_encrypted) {
      // The first concurrent writer migrates all legacy fields. Each writer then applies its own sparse patch.
      const migration = await admin().from("assets")
        .update({ ...encryptMetadata(estate, id, mapAsset(prior.data)), metadata_encrypted: true })
        .eq("id", id).eq("metadata_encrypted", false);
      if (migration.error) throw migration.error;
    }
    patch = { ...patch, ...encryptMetadata(estate, id, patch) };
    const { data, error } = await admin()
      .from("assets")
      .update(Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)))
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapAsset(data) : null;
  },
  async deleteAsset(id: string): Promise<void> {
    const { error } = await admin().from("assets").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  async listAssetFilesByAsset(assetId: string): Promise<AssetFile[]> {
    const { data } = await admin()
      .from("asset_files")
      .select("*")
      .eq("asset_id", assetId)
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapAssetFile);
  },
  async listAssetFilesByEstate(estateId: string): Promise<AssetFile[]> {
    const { data } = await admin()
      .from("asset_files")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapAssetFile);
  },
  async getAssetFileById(id: string): Promise<AssetFile | null> {
    const { data, error } = await admin()
      .from("asset_files")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? mapAssetFile(data) : null;
  },
  async createAssetFile(
    input: Omit<AssetFile, "id" | "created_at" | "updated_at"> & { id?: string }
  ): Promise<AssetFile> {
    const { data, error } = await admin()
      .from("asset_files")
      .insert({ ...input, id: input.id ?? crypto.randomUUID() })
      .select("*")
      .single();
    return mapAssetFile(unwrap(data, error, "Failed to save asset file metadata"));
  },
  async deleteAssetFile(id: string): Promise<void> {
    const { error } = await admin().from("asset_files").delete().eq("id", id);
    if (error) throw error;
  },

  async listBeneficiariesByEstate(estateId: string): Promise<Beneficiary[]> {
    const { data } = await admin()
      .from("beneficiaries")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: true });
    return (data ?? []).map(mapBeneficiary);
  },
  async beneficiarySummary<K extends keyof SummaryRows>(view: K, userId: string): Promise<SummaryRow<K>[]> {
    const rows: SummaryRow<K>[] = [];
    for (;;) {
      const { data, error } = await admin().from(view).select("*").eq("user_id", userId)
        .order("beneficiary_id").order(summaryOrder[view]).range(rows.length, rows.length + 499);
      if (error) throw error;
      rows.push(...(data ?? []) as SummaryRow<K>[]);
      if (!data || data.length < 500) return rows;
    }
  },
  async listBeneficiariesByUser(userId: string): Promise<Beneficiary[]> {
    const { data } = await admin()
      .from("beneficiaries")
      .select("*")
      .eq("user_id", userId);
    return (data ?? []).map(mapBeneficiary);
  },
  async getBeneficiaryById(id: string): Promise<Beneficiary | null> {
    const { data } = await admin()
      .from("beneficiaries")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    return data ? mapBeneficiary(data) : null;
  },
  async createBeneficiary(
    input: Omit<
      Beneficiary,
      "id" | "invited_at" | "accepted_at" | "revoked_at" | "created_at" | "updated_at"
    > & { id?: string; accepted_at?: string | null }
  ): Promise<Beneficiary> {
    const { data, error } = await admin()
      .from("beneficiaries")
      .insert({
        ...input,
        id: input.id ?? crypto.randomUUID(),
        email: input.email.toLowerCase(),
      })
      .select("*")
      .single();
    return mapBeneficiary(unwrap(data, error, "Failed to create beneficiary"));
  },
  async updateBeneficiaryIfStatus(id: string, expectedStatus: Beneficiary["status"], patch: Partial<{
      user_id: string | null;
      status: Beneficiary["status"];
      accepted_at: string | null;
      revoked_at: string | null;
    }>) {
    return this.updateBeneficiary(id, patch, expectedStatus);
  },
  async updateBeneficiary(
    id: string,
    patch: Partial<{
      user_id: string | null;
      status: Beneficiary["status"];
      accepted_at: string | null;
      revoked_at: string | null;
    }>,
    expectedStatus?: Beneficiary["status"]
  ): Promise<Beneficiary | null> {
    let query = admin().from("beneficiaries").update(patch).eq("id", id);
    if (expectedStatus !== undefined) query = query.eq("status", expectedStatus);
    const { data, error } = await query.select("*").maybeSingle();
    if (error) throw error;
    return data ? mapBeneficiary(data) : null;
  },

  async listVerifiersByEstate(estateId: string): Promise<TrustedVerifier[]> {
    const { data } = await admin()
      .from("trusted_verifiers")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: true });
    return (data ?? []).map(mapVerifier);
  },
  async listVerifiersByUser(userId: string): Promise<TrustedVerifier[]> {
    const { data } = await admin()
      .from("trusted_verifiers")
      .select("*")
      .eq("user_id", userId);
    return (data ?? []).map(mapVerifier);
  },
  async getVerifierById(id: string): Promise<TrustedVerifier | null> {
    const { data } = await admin()
      .from("trusted_verifiers")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    return data ? mapVerifier(data) : null;
  },
  async createVerifier(
    input: Omit<
      TrustedVerifier,
      "id" | "invited_at" | "accepted_at" | "revoked_at" | "created_at" | "updated_at"
    > & { id?: string; accepted_at?: string | null }
  ): Promise<TrustedVerifier> {
    const { data, error } = await admin()
      .from("trusted_verifiers")
      .insert({
        ...input,
        id: input.id ?? crypto.randomUUID(),
        email: input.email.toLowerCase(),
      })
      .select("*")
      .single();
    return mapVerifier(unwrap(data, error, "Failed to appoint verifier"));
  },
  async updateVerifierIfStatus(id: string, expectedStatus: TrustedVerifier["status"], patch: Partial<{
      user_id: string | null;
      status: TrustedVerifier["status"];
      accepted_at: string | null;
      revoked_at: string | null;
    }>) {
    return this.updateVerifier(id, patch, expectedStatus);
  },
  async updateVerifier(
    id: string,
    patch: Partial<{
      user_id: string | null;
      status: TrustedVerifier["status"];
      accepted_at: string | null;
      revoked_at: string | null;
    }>,
    expectedStatus?: TrustedVerifier["status"]
  ): Promise<TrustedVerifier | null> {
    let query = admin().from("trusted_verifiers").update(patch).eq("id", id);
    if (expectedStatus !== undefined) query = query.eq("status", expectedStatus);
    const { data, error } = await query.select("*").maybeSingle();
    if (error) throw error;
    return data ? mapVerifier(data) : null;
  },

  async listInvitationsByEmail(email: string): Promise<Invitation[]> {
    const { data } = await admin()
      .from("invitations")
      .select("*")
      .eq("invitee_email", email.toLowerCase())
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapInvitation);
  },
  async listInvitationsByEstate(estateId: string): Promise<Invitation[]> {
    const { data } = await admin()
      .from("invitations")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapInvitation);
  },
  async getInvitationByTokenHash(hash: string): Promise<Invitation | null> {
    const { data } = await admin()
      .from("invitations")
      .select("*")
      .eq("token_hash", hash)
      .maybeSingle();
    return data ? mapInvitation(data) : null;
  },
  async getInvitationById(id: string): Promise<Invitation | null> {
    const { data } = await admin()
      .from("invitations")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    return data ? mapInvitation(data) : null;
  },
  async createInvitation(
    input: Omit<Invitation, "id" | "responded_at" | "created_at" | "updated_at">
  ): Promise<Invitation> {
    const { data, error } = await admin()
      .from("invitations")
      .insert({
        ...input,
        invitee_email: input.invitee_email.toLowerCase(),
      })
      .select("*")
      .single();
    return mapInvitation(unwrap(data, error, "Failed to create invitation"));
  },
  async cancelPendingInvitationsForTarget(id: string) {
    const { error } = await admin().from("invitations").update({ status: "revoked" })
      .eq("target_record_id", id).eq("status", "pending");
    if (error) throw error;
  },
  async reinviteRole(table: "beneficiaries" | "trusted_verifiers", id: string,
    input: Pick<Beneficiary, "full_name" | "relationship" | "user_id" | "estate_id">) {
    const now = new Date().toISOString();
    const { data: row, error } = await admin().from(table).update({
      status: "invited", accepted_at: null, revoked_at: null, invited_at: now,
      full_name: input.full_name, relationship: input.relationship, user_id: input.user_id,
    }).eq("id", id).eq("estate_id", input.estate_id).in("status", ["declined", "revoked"]).select("*").maybeSingle();
    if (error) throw error;
    if (!row) return null;
    return table === "beneficiaries" ? mapBeneficiary(row) : mapVerifier(row);
  },
  async updateInvitationIfPending(id: string, status: "accepted" | "declined" | "expired", userId: string) {
    const { data, error } = await admin().rpc("respond_pending_invitation", {
      p_id: id, p_status: status, p_user: userId,
    });
    if (error) throw workflowError(error);
    return data ? mapInvitation(data) : null;
  },

  async getAssetPermissionById(id: string) {
    const { data, error } = await admin().from("asset_permissions").select("*")
      .eq("id", id).is("revoked_at", null).maybeSingle();
    if (error) throw error;
    return data ? mapAssetPermission(data) : null;
  },
  async listAssetPermissionsByEstate(estateId: string): Promise<AssetPermission[]> {
    const { data } = await admin()
      .from("asset_permissions")
      .select("*")
      .eq("estate_id", estateId)
      .is("revoked_at", null);
    return (data ?? []).map(mapAssetPermission);
  },
  async listAssetPermissionsByBeneficiary(
    beneficiaryId: string
  ): Promise<AssetPermission[]> {
    const { data } = await admin()
      .from("asset_permissions")
      .select("*")
      .eq("beneficiary_id", beneficiaryId)
      .is("revoked_at", null);
    return (data ?? []).map(mapAssetPermission);
  },
  async upsertAssetPermission(input: {
    estate_id: string;
    asset_id: string;
    beneficiary_id: string;
    permission_level: AssetPermission["permission_level"];
    granted_by: string;
  }): Promise<AssetPermission> {
    const { data, error } = await admin()
      .from("asset_permissions")
      .upsert(
        {
          ...input,
          revoked_at: null,
        },
        { onConflict: "asset_id,beneficiary_id" }
      )
      .select("*")
      .single();
    return mapAssetPermission(unwrap(data, error, "Failed to update permission"));
  },
  async revokeAssetPermission(id: string, estateId: string): Promise<boolean> {
    const { data, error } = await admin()
      .from("asset_permissions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id).eq("estate_id", estateId).is("revoked_at", null).select("id").maybeSingle();
    if (error) throw error;
    return Boolean(data);
  },

  async getCheckinSettingsByEstate(estateId: string): Promise<CheckinSettings | null> {
    const { data } = await admin()
      .from("checkin_settings")
      .select("*")
      .eq("estate_id", estateId)
      .maybeSingle();
    return data ? mapCheckinSettings(data) : null;
  },
  async listCheckinSettingsForSweep() {
    const rows: CheckinSettings[] = [];
    for (;;) {
      let query = admin().from("checkin_settings").select("*").in("status", ["active", "overdue"])
        .order("id").limit(500);
      if (rows.length) query = query.gt("id", rows[rows.length - 1].id);
      const { data, error } = await query;
      if (error) throw error;
      if (!data?.length) return rows;
      rows.push(...data.map(mapCheckinSettings));
    }
  },
  async claimCheckin(current: CheckinSettings, next: CheckinSettings) {
    const { data, error } = await admin().rpc("claim_checkin", {
      p_id: current.id, p_status: current.status, p_version: current.updated_at,
      p_due: current.next_checkin_due_at, p_count: current.reminder_sent_count,
      p_next: next.status, p_grace: next.grace_expires_at, p_last: next.last_reminder_at ?? null,
    });
    if (error) throw error;
    return data === true;
  },
  async saveCheckinConfiguration(config: CheckinConfiguration): Promise<CheckinSettings> {
    const { data, error } = await admin().rpc("save_checkin_configuration", { config });
    return mapCheckinSettings(unwrap(data, error, "Failed to save check-in configuration"));
  },
  async upsertCheckinSettings(
    input: Omit<CheckinSettings, "id" | "created_at" | "updated_at">
  ): Promise<CheckinSettings> {
    const { data, error } = await admin()
      .from("checkin_settings")
      .upsert(input, { onConflict: "estate_id" })
      .select("*")
      .single();
    return mapCheckinSettings(unwrap(data, error, "Failed to update check-in settings"));
  },
  async listCheckinHistoryByEstate(estateId: string): Promise<CheckinHistoryItem[]> {
    const { data } = await admin()
      .from("checkin_history")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: false })
      .limit(50);
    return (data ?? []).map(mapCheckinHistory);
  },
  async createCheckinHistory(
    input: Omit<CheckinHistoryItem, "id" | "created_at">
  ): Promise<void> {
    await admin().from("checkin_history").insert(input);
  },

  async listAccessRequestsByEstate(estateId: string): Promise<AccessRequest[]> {
    const { data } = await admin()
      .from("access_requests")
      .select("*")
      .eq("estate_id", estateId)
      .order("submitted_at", { ascending: false });
    return (data ?? []).map(mapAccessRequest);
  },
  async listAccessRequestsByRequester(userId: string): Promise<AccessRequest[]> {
    const { data } = await admin()
      .from("access_requests")
      .select("*")
      .eq("requester_user_id", userId)
      .order("submitted_at", { ascending: false });
    return (data ?? []).map(mapAccessRequest);
  },
  async listAllAccessRequests(): Promise<AccessRequest[]> {
    const { data } = await admin()
      .from("access_requests")
      .select("*")
      .order("submitted_at", { ascending: false });
    return (data ?? []).map(mapAccessRequest);
  },
  async getAccessRequestById(id: string): Promise<AccessRequest | null> {
    const { data } = await admin()
      .from("access_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    return data ? mapAccessRequest(data) : null;
  },
  async createAccessRequestWithAssets(
    input: Omit<
      AccessRequest,
      | "id"
      | "approved_at"
      | "waiting_period_ends_at"
      | "access_granted_at"
      | "cancelled_by_owner_at"
      | "cancellation_reason"
      | "created_at"
      | "updated_at"
    >,
    assetIds: string[]
  ): Promise<AccessRequest> {
    const { data, error } = await admin().rpc("submit_access_request", {
      p_request: input, p_assets: assetIds,
    });
    if (error?.code === "23505") throw new Conflict("An access request is already open for this asset.");
    return mapAccessRequest(unwrap(data, error, "Failed to submit access request"));
  },
  async updateAccessRequestIfStatus(id: string, expectedStatus: AccessRequest["status"], patch: Partial<{
      status: AccessRequest["status"];
      approved_at: string | null;
      waiting_period_ends_at: string | null;
      access_granted_at: string | null;
      cancelled_by_owner_at: string | null;
      cancellation_reason: string | null;
    }>) {
    return this.updateAccessRequest(id, patch, expectedStatus);
  },
  async updateAccessRequest(
    id: string,
    patch: Partial<{
      status: AccessRequest["status"];
      approved_at: string | null;
      waiting_period_ends_at: string | null;
      access_granted_at: string | null;
      cancelled_by_owner_at: string | null;
      cancellation_reason: string | null;
    }>,
    expectedStatus?: AccessRequest["status"]
  ): Promise<AccessRequest | null> {
    let query = admin().from("access_requests").update(patch).eq("id", id);
    if (expectedStatus !== undefined) query = query.eq("status", expectedStatus);
    const { data, error } = await query.select("*").maybeSingle();
    if (error) throw error;
    return data ? mapAccessRequest(data) : null;
  },
  async listRequestAssetIds(requestId: string): Promise<string[]> {
    const { data } = await admin()
      .from("request_assets")
      .select("asset_id")
      .eq("access_request_id", requestId);
    return (data ?? []).map((r) => String(r.asset_id));
  },

  async listVerificationVotesByRequest(requestId: string): Promise<VerificationVote[]> {
    const { data } = await admin()
      .from("verification_votes")
      .select("*")
      .eq("access_request_id", requestId)
      .order("voted_at", { ascending: true });
    return (data ?? []).map(mapVerificationVote);
  },
  async listVerificationVotesByVerifierUser(
    verifierUserId: string
  ): Promise<VerificationVote[]> {
    const { data } = await admin()
      .from("verification_votes")
      .select("*")
      .eq("verifier_user_id", verifierUserId)
      .order("voted_at", { ascending: false });
    return (data ?? []).map(mapVerificationVote);
  },
  async cancelAccessRequestAtomic(id: string, owner: string, reason: string) {
    const { data, error } = await admin().rpc("cancel_access_request", {
      p_request_id: id, p_owner_id: owner, p_reason: reason,
    });
    if (error || !data) throw workflowError(error);
    return mapAccessRequest(data);
  },
  async castVerificationVoteAtomic(input: {
    requestId: string;
    verifierUserId: string;
    decision: VerificationDecision;
    comment: string;
  }): Promise<{
    request: AccessRequest;
    approveCount: number;
    rejectCount: number;
  }> {
    const { data, error } = await admin().rpc("cast_verification_vote", {
      p_request_id: input.requestId,
      p_verifier_user_id: input.verifierUserId,
      p_decision: input.decision,
      p_comment: input.comment,
    });
    if (error || !data) {
      throw workflowError(error);
    }
    const req = await this.getAccessRequestById(input.requestId);
    if (!req) throw new Error("Access request missing after vote.");
    return {
      request: req,
      approveCount: Number((data as Record<string, unknown>).approve_count ?? 0),
      rejectCount: Number((data as Record<string, unknown>).reject_count ?? 0),
    };
  },
  async finalizeWaitingPeriodReleaseAtomic(input: {
    requestId: string;
    grantDurationDays?: number;
  }): Promise<{ request: AccessRequest; grantedCount: number }> {
    const { data, error } = await admin().rpc("finalize_waiting_period_release", {
      p_request_id: input.requestId,
      p_grant_duration_days: input.grantDurationDays ?? 30,
    });
    if (error || !data) {
      throw workflowError(error);
    }
    const req = await this.getAccessRequestById(input.requestId);
    if (!req) throw new Error("Access request missing after release.");
    return {
      request: req,
      grantedCount: Number((data as Record<string, unknown>).granted_asset_count ?? 0),
    };
  },

  async listVerificationEvidenceByRequest(
    requestId: string
  ): Promise<VerificationEvidence[]> {
    const { data } = await admin()
      .from("verification_evidence")
      .select("*")
      .eq("access_request_id", requestId)
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapVerificationEvidence);
  },
  async getVerificationEvidenceById(id: string): Promise<VerificationEvidence | null> {
    const { data, error } = await admin()
      .from("verification_evidence")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? mapVerificationEvidence(data) : null;
  },
  async createVerificationEvidence(
    input: Omit<VerificationEvidence, "id" | "created_at"> & { id?: string }
  ): Promise<VerificationEvidence> {
    const { data, error } = await admin()
      .from("verification_evidence")
      .insert(input)
      .select("*")
      .single();
    if (error) throw workflowError(error);
    return mapVerificationEvidence(unwrap(data, error, "Failed to save evidence metadata"));
  },

  async getAccessGrantById(id: string): Promise<AccessGrant | null> {
    const { data, error } = await admin().from("access_grants").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? mapAccessGrant(data) : null;
  },
  async listAccessGrantsByEstate(estateId: string): Promise<AccessGrant[]> {
    const { data } = await admin()
      .from("access_grants")
      .select("*")
      .eq("estate_id", estateId)
      .order("granted_at", { ascending: false });
    return (data ?? []).map(mapAccessGrant);
  },
  async listAccessGrantsByBeneficiary(beneficiaryId: string): Promise<AccessGrant[]> {
    const { data } = await admin()
      .from("access_grants")
      .select("*")
      .eq("beneficiary_id", beneficiaryId)
      .order("granted_at", { ascending: false });
    return (data ?? []).map(mapAccessGrant);
  },
  async getActiveAccessGrantForAsset(
    beneficiaryId: string,
    assetId: string
  ): Promise<AccessGrant | null> {
    const { data } = await admin()
      .from("access_grants")
      .select("*")
      .eq("beneficiary_id", beneficiaryId)
      .eq("asset_id", assetId)
      .eq("status", "active")
      .is("revoked_at", null)
      .order("granted_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!data) return null;
    const grant = mapAccessGrant(data);
    if (new Date(grant.expires_at).getTime() <= Date.now()) {
      await this.updateAccessGrant(grant.id, { status: "expired" });
      return null;
    }
    return grant;
  },
  async updateAccessGrant(
    id: string,
    patch: Partial<{
      status: AccessGrant["status"];
      revoked_at: string | null;
      revoked_by: string | null;
    }>
  ): Promise<void> {
    await admin().from("access_grants").update(patch).eq("id", id);
  },

  async countUnreadNotifications(userId: string) {
    const { count, error } = await admin().from("notifications")
      .select("id", { count: "exact", head: true }).eq("user_id", userId).eq("is_read", false);
    if (error) throw error;
    return count ?? 0;
  },
  async listNotificationsByUser(userId: string, limit = 50, cursor?: AuditPosition): Promise<NotificationItem[]> {
    let query = admin().from("notifications").select("*").eq("user_id", userId)
      .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(limit);
    if (cursor) {
      const { created_at, id } = cursor;
      query = query.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map(mapNotification);
  },
  async createNotification(
    input: Omit<NotificationItem, "id" | "is_read" | "read_at" | "created_at">
  ): Promise<NotificationItem> {
    const { data, error } = await admin()
      .from("notifications")
      .insert(input)
      .select("*")
      .single();
    return mapNotification(unwrap(data, error, "Failed to create notification"));
  },
  async claimFailedNotifications(before: string, now: string) {
    const { data, error } = await admin().rpc("claim_failed_notifications", { p_before: before, p_now: now });
    if (error) throw error;
    return ((data ?? []) as Record<string, unknown>[]).map(mapNotification);
  },
  async markEmailDelivered(id: string) {
    const { error } = await admin().from("notifications")
      .update({ delivery_channel: "email_provider", delivery_error: null }).eq("id", id);
    if (error) throw error;
  },
  async markNotificationRead(id: string, userId: string): Promise<void> {
    await admin()
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", userId);
  },
  async markAllNotificationsRead(userId: string): Promise<void> {
    await admin()
      .from("notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("is_read", false);
  },

  async listAuditLogs(filter: {
    estateId?: string;
    actorId?: string;
    limit?: number;
    cursor?: AuditPosition;
  }): Promise<AuditLogEntry[]> {
    let q = admin()
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .limit(Math.min(200, filter.limit ?? 100));
    if (filter.estateId) q = q.eq("estate_id", filter.estateId);
    if (filter.actorId) q = q.eq("actor_id", filter.actorId);
    if (filter.cursor) {
      const { created_at, id } = filter.cursor;
      q = q.or(`created_at.lt.${created_at},and(created_at.eq.${created_at},id.lt.${id})`);
    }
    const { data, error } = await q;
    if (error) throw error;
    return (data ?? []).map(mapAuditLog);
  },
  async appendAuditLog(
    input: AuditLogEntry
  ): Promise<void> {
    const { error } = await admin().from("audit_logs").insert(input);
    if (error) throw error;
  },

  async listLegacyMessagesByEstate(estateId: string): Promise<LegacyMessage[]> {
    const { data } = await admin()
      .from("legacy_messages")
      .select("*")
      .eq("estate_id", estateId)
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapLegacyMessage);
  },
  async listLegacyMessagesForBeneficiary(
    beneficiaryId: string
  ): Promise<LegacyMessage[]> {
    const { data } = await admin()
      .from("legacy_messages")
      .select("*")
      .eq("beneficiary_id", beneficiaryId)
      .eq("status", "released")
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapLegacyMessage);
  },
  async getLegacyMessageById(id: string): Promise<LegacyMessage | null> {
    const { data, error } = await admin()
      .from("legacy_messages")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? mapLegacyMessage(data) : null;
  },
  async createLegacyMessage(
    input: Omit<LegacyMessage, "id" | "created_at" | "updated_at"> & { id?: string }
  ): Promise<LegacyMessage> {
    const { data, error } = await admin()
      .from("legacy_messages")
      .insert(input)
      .select("*")
      .single();
    return mapLegacyMessage(unwrap(data, error, "Failed to create legacy message"));
  },
  async updateLegacyMessageStatus(
    id: string,
    status: LegacyMessage["status"]
  ): Promise<LegacyMessage | null> {
    const { data } = await admin()
      .from("legacy_messages")
      .update({ status })
      .eq("id", id)
      .select("*")
      .maybeSingle();
    return data ? mapLegacyMessage(data) : null;
  },
  async deleteLegacyMessage(id: string): Promise<void> {
    const { error } = await admin().from("legacy_messages").delete().eq("id", id);
    if (error) throw error;
  },

  async getEmergencyCardByEstate(estateId: string): Promise<EmergencyCard | null> {
    const { data } = await admin()
      .from("emergency_cards")
      .select("*")
      .eq("estate_id", estateId)
      .maybeSingle();
    return data ? mapEmergencyCard(data) : null;
  },
  async getEmergencyCardByToken(token: string): Promise<EmergencyCard | null> {
    const { data } = await admin()
      .from("emergency_cards")
      .select("*")
      .eq("public_token", token)
      .maybeSingle();
    return data ? mapEmergencyCard(data) : null;
  },
  async upsertEmergencyCard(
    input: Omit<EmergencyCard, "id" | "created_at" | "updated_at">
  ): Promise<EmergencyCard> {
    const { data, error } = await admin()
      .from("emergency_cards")
      .upsert(input, { onConflict: "estate_id" })
      .select("*")
      .single();
    return mapEmergencyCard(unwrap(data, error, "Failed to save emergency card"));
  },

  async listEstateFeatureRecords(
    estateId: string,
    recordType: EstateFeatureRecordType
  ): Promise<EstateFeatureRecord[]> {
    const { data, error } = await admin()
      .from("estate_feature_records")
      .select("*")
      .eq("estate_id", estateId)
      .eq("record_type", recordType)
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Failed to load estate feature records: ${error.message}`);
    return (data ?? []).map(mapEstateFeatureRecord);
  },
  async getEstateFeatureRecord(
    estateId: string,
    recordType: EstateFeatureRecordType,
    recordKey: string
  ): Promise<EstateFeatureRecord | null> {
    const { data, error } = await admin()
      .from("estate_feature_records")
      .select("*")
      .eq("estate_id", estateId)
      .eq("record_type", recordType)
      .eq("record_key", recordKey)
      .maybeSingle();
    if (error) throw new Error(`Failed to load estate feature record: ${error.message}`);
    return data ? mapEstateFeatureRecord(data) : null;
  },
  async listEstateFeatureRecordsByKey(
    recordType: EstateFeatureRecordType,
    recordKey: string
  ): Promise<EstateFeatureRecord[]> {
    const { data, error } = await admin()
      .from("estate_feature_records")
      .select("*")
      .eq("record_type", recordType)
      .eq("record_key", recordKey)
      .order("created_at", { ascending: false });
    if (error) throw new Error(`Failed to load estate feature records: ${error.message}`);
    return (data ?? []).map(mapEstateFeatureRecord);
  },
  async upsertEstateFeatureRecord(input: {
    estate_id: string;
    owner_id: string;
    record_type: EstateFeatureRecordType;
    record_key: string;
    payload: Record<string, unknown>;
  }): Promise<EstateFeatureRecord> {
    const existing = await this.getEstateFeatureRecord(
      input.estate_id,
      input.record_type,
      input.record_key
    );
    const { data, error } = await admin()
      .from("estate_feature_records")
      .upsert(
        {
          id: existing?.id ?? crypto.randomUUID(),
          estate_id: input.estate_id,
          owner_id: input.owner_id,
          record_type: input.record_type,
          record_key: input.record_key,
          payload_json: input.payload,
        },
        { onConflict: "estate_id,record_type,record_key" }
      )
      .select("*")
      .single();
    return mapEstateFeatureRecord(
      unwrap(data, error, "Failed to save estate feature record")
    );
  },
  async deleteEstateFeatureRecord(
    estateId: string,
    recordType: EstateFeatureRecordType,
    recordKey: string
  ): Promise<void> {
    const { error } = await admin()
      .from("estate_feature_records")
      .delete()
      .eq("estate_id", estateId)
      .eq("record_type", recordType)
      .eq("record_key", recordKey);
    if (error) throw new Error(`Failed to delete estate feature record: ${error.message}`);
  },

  async listMisuseReports(): Promise<MisuseReport[]> {
    const { data } = await admin()
      .from("misuse_reports")
      .select("*")
      .order("created_at", { ascending: false });
    return (data ?? []).map(mapMisuseReport);
  },
  async createMisuseReport(
    input: Omit<MisuseReport, "id" | "admin_notes" | "resolved_by" | "created_at" | "updated_at">
  ): Promise<MisuseReport> {
    const { data, error } = await admin()
      .from("misuse_reports")
      .insert(input)
      .select("*")
      .single();
    return mapMisuseReport(unwrap(data, error, "Failed to submit misuse report"));
  },
  async updateMisuseReport(
    id: string,
    patch: Partial<{
      status: MisuseReport["status"];
      admin_notes: string;
      resolved_by: string | null;
    }>
  ): Promise<MisuseReport | null> {
    const { data } = await admin()
      .from("misuse_reports")
      .update(patch)
      .eq("id", id)
      .select("*")
      .maybeSingle();
    return data ? mapMisuseReport(data) : null;
  },

  async purgeDemoData(): Promise<{
    assetPaths: string[];
    evidencePaths: string[];
    legacyPaths: string[];
  }> {
    const { data: estates } = await admin()
      .from("estates")
      .select("id")
      .eq("is_demo", true);
    const estateIds = (estates ?? []).map((e) => String(e.id));
    const assetPaths: string[] = [];
    const evidencePaths: string[] = [];
    const legacyPaths: string[] = [];
    if (estateIds.length > 0) {
      const { data: af } = await admin()
        .from("asset_files")
        .select("storage_path")
        .in("estate_id", estateIds);
      (af ?? []).forEach((r) => assetPaths.push(String(r.storage_path)));
      const { data: ev } = await admin()
        .from("verification_evidence")
        .select("storage_path")
        .in("estate_id", estateIds);
      (ev ?? []).forEach((r) => evidencePaths.push(String(r.storage_path)));
      const { data: lm } = await admin()
        .from("legacy_messages")
        .select("attachment_storage_path")
        .in("estate_id", estateIds)
        .not("attachment_storage_path", "is", null);
      (lm ?? []).forEach((r) => legacyPaths.push(String(r.attachment_storage_path)));
    }
    await admin().from("estates").delete().eq("is_demo", true);
    await admin().from("profiles").delete().eq("is_demo_account", true);
    return { assetPaths, evidencePaths, legacyPaths };
  },
};
