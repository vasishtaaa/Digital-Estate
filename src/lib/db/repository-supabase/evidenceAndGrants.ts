import { mapAccessGrant, mapVerificationEvidence } from "../mappers";
import type { AccessGrant, VerificationEvidence } from "@/types/database";
import { admin, workflowError, unwrap } from "./shared";

export const evidenceAndGrants = {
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
};
