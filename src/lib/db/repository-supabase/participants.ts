import { summaryOrder, type SummaryRows, type SummaryRow } from "../beneficiary-summary";
import crypto from "node:crypto";
import { mapAssetPermission, mapBeneficiary, mapInvitation, mapVerifier } from "../mappers";
import type { AssetPermission, Beneficiary, Invitation, TrustedVerifier } from "@/types/database";
import { admin, workflowError, unwrap } from "./shared";

export const participants = {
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
};
