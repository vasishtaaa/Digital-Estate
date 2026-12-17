import { Conflict } from "@/lib/errors";
import { mapAccessRequest, mapVerificationVote } from "../mappers";
import type { AccessRequest, VerificationDecision, VerificationVote } from "@/types/database";
import { admin, workflowError, unwrap } from "./shared";

export const requests = {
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
};
