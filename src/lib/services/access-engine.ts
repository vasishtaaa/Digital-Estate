import type {
  AccessGrant,
  AccessRequest,
  Asset,
  AssetFile,
  AssetPermission,
  Beneficiary,
  CheckinSettings,
  Estate,
  PermissionLevel,
  Profile,
  TrustedVerifier,
  VerificationDecision,
  VerificationVote,
} from "@/types/database";

/** Default maximum lifetime for an open emergency access request (30 days). */
export const DEFAULT_REQUEST_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Default duration for released per-asset access grants (30 days). */
export const DEFAULT_GRANT_DURATION_DAYS = 30;

/** Default threshold (hours) before an unvoted verifier is flagged unresponsive. */
export const DEFAULT_VERIFIER_UNRESPONSIVE_HOURS = 48;

export type VerifierRelationshipGroup =
  | "legal"
  | "medical"
  | "family"
  | "financial"
  | "community";

/**
 * Classifies a verifier's relationship string into a canonical independence group
 * so quorum rules can require approvals from different relationship groups.
 */
export function classifyVerifierRelationshipGroup(
  relationship: string
): VerifierRelationshipGroup {
  const norm = relationship.trim().toLowerCase();
  if (/\b(attorney|lawyer|counsel|solicitor|notary|legal|advocate)\b/.test(norm)) {
    return "legal";
  }
  if (/\b(physician|doctor|dr\.?|nurse|medical|clinician|surgeon|therapist)\b/.test(norm)) {
    return "medical";
  }
  if (
    /\b(spouse|partner|wife|husband|sibling|brother|sister|parent|mother|father|child|son|daughter|relative|family|cousin|aunt|uncle)\b/.test(
      norm
    )
  ) {
    return "family";
  }
  if (/\b(accountant|cpa|advisor|banker|financial|wealth|auditor|tax)\b/.test(norm)) {
    return "financial";
  }
  return "community";
}

const TERMINAL_REQUEST_STATUSES: ReadonlySet<AccessRequest["status"]> = new Set([
  "cancelled",
  "rejected",
  "expired",
  "revoked",
  "access_granted",
]);

export type EngineResult<T> =
  | { allowed: true; data: T }
  | { allowed: false; reason: string };

/**
 * Checks whether an access request has expired either by explicit status
 * or by exceeding the maximum request lifetime from `submitted_at`.
 */
export function isAccessRequestExpired(
  request: Pick<AccessRequest, "status" | "submitted_at">,
  nowMs = Date.now(),
  maxRequestTtlMs = DEFAULT_REQUEST_TTL_MS
): boolean {
  if (request.status === "expired") return true;
  const submittedMs = new Date(request.submitted_at).getTime();
  if (Number.isNaN(submittedMs)) return true;
  return nowMs > submittedMs + maxRequestTtlMs;
}

/**
 * Stage 1: Validate an emergency access request submission.
 * Default deny: requires an accepted beneficiary and rejects unassigned/revoked assets.
 */
export function validateAccessRequestCreation(params: {
  estate: Pick<Estate, "id" | "status"> | null;
  beneficiary: Pick<Beneficiary, "id" | "estate_id" | "status"> | null;
  assignedPermissions: ReadonlyArray<
    Pick<AssetPermission, "asset_id" | "beneficiary_id" | "revoked_at">
  >;
  requestedAssetIds: ReadonlyArray<string>;
}): EngineResult<{ validAssetIds: string[] }> {
  if (!params.estate) {
    return { allowed: false, reason: "Estate not found." };
  }
  if (params.estate.status === "locked") {
    return {
      allowed: false,
      reason: "Forbidden: Estate is locked and cannot accept new requests.",
    };
  }
  if (
    !params.beneficiary ||
    params.beneficiary.estate_id !== params.estate.id ||
    params.beneficiary.status !== "accepted"
  ) {
    return {
      allowed: false,
      reason:
        "Unauthorized: Only accepted beneficiaries of this estate can submit emergency requests.",
    };
  }
  if (params.requestedAssetIds.length === 0) {
    return {
      allowed: false,
      reason: "At least one assigned asset must be requested.",
    };
  }

  const allowedAssetIds = new Set(
    params.assignedPermissions
      .filter((p) => p.beneficiary_id === params.beneficiary!.id && !p.revoked_at)
      .map((p) => p.asset_id)
  );

  const uniqueRequested = Array.from(new Set(params.requestedAssetIds));
  const unauthorizedAsset = uniqueRequested.find((id) => !allowedAssetIds.has(id));
  if (unauthorizedAsset !== undefined) {
    return {
      allowed: false,
      reason:
        "Authorization violation: One or more requested assets are not assigned to you.",
    };
  }

  return { allowed: true, data: { validAssetIds: uniqueRequested } };
}

/**
 * Stage 2: Validate whether a user can attach supporting evidence to a request.
 * Default deny: only the requesting beneficiary on an active, non-expired request.
 */
export function validateEvidenceUpload(params: {
  request: Pick<AccessRequest, "id" | "requester_user_id" | "status" | "submitted_at"> | null;
  actorUserId: string;
  nowMs?: number;
  maxRequestTtlMs?: number;
}): EngineResult<true> {
  if (!params.request) {
    return { allowed: false, reason: "Access request not found." };
  }
  if (params.request.requester_user_id !== params.actorUserId) {
    return {
      allowed: false,
      reason: "Only the requesting beneficiary may upload supporting evidence.",
    };
  }
  if (isAccessRequestExpired(params.request, params.nowMs, params.maxRequestTtlMs)) {
    return {
      allowed: false,
      reason: "Access request has expired and can no longer accept evidence.",
    };
  }
  if (params.request.status === "approved" || TERMINAL_REQUEST_STATUSES.has(params.request.status)) {
    return {
      allowed: false,
      reason: `Cannot upload evidence to a request in '${params.request.status}' state.`,
    };
  }
  return { allowed: true, data: true };
}

/**
 * Stage 3: Pure verification vote & approval threshold evaluation.
 * Enforces:
 * - No expired or terminal/released requests
 * - No self-approval by the requesting beneficiary
 * - Verifier must be accepted for the request's estate
 * - No duplicate votes by the same verifier
 * - Quorum threshold & waiting-period start timestamp
 */
export function evaluateVerificationVote(params: {
  request: Pick<
    AccessRequest,
    | "id"
    | "estate_id"
    | "requester_user_id"
    | "status"
    | "submitted_at"
    | "required_approvals_snapshot"
    | "waiting_period_hours_snapshot"
    | "approved_at"
    | "waiting_period_ends_at"
  > | null;
  verifier: Pick<TrustedVerifier, "id" | "estate_id" | "user_id" | "status" | "relationship"> | null;
  verifierUserId: string;
  existingVotes: ReadonlyArray<
    Pick<VerificationVote, "verifier_id" | "verifier_user_id" | "decision">
  >;
  estateVerifiers?: ReadonlyArray<Pick<TrustedVerifier, "id" | "relationship">>;
  decision: VerificationDecision;
  nowMs?: number;
  maxRequestTtlMs?: number;
}): EngineResult<{
  nextStatus: AccessRequest["status"];
  approveCount: number;
  rejectCount: number;
  distinctApprovalGroups: VerifierRelationshipGroup[];
  quorumDiversityMet: boolean;
  approvedAt: string | null;
  waitingPeriodEndsAt: string | null;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (!params.request) {
    return { allowed: false, reason: "Access request not found." };
  }
  if (isAccessRequestExpired(params.request, nowMs, params.maxRequestTtlMs)) {
    return {
      allowed: false,
      reason: "Access request has expired and can no longer accept verification votes.",
    };
  }
  if (TERMINAL_REQUEST_STATUSES.has(params.request.status)) {
    return {
      allowed: false,
      reason: `Request is already in '${params.request.status}' state and cannot accept votes.`,
    };
  }
  if (params.request.requester_user_id === params.verifierUserId) {
    return {
      allowed: false,
      reason: "Self-verification by the requesting beneficiary is strictly forbidden.",
    };
  }
  if (
    !params.verifier ||
    params.verifier.user_id !== params.verifierUserId ||
    params.verifier.estate_id !== params.request.estate_id ||
    params.verifier.status !== "accepted"
  ) {
    return {
      allowed: false,
      reason: "Forbidden: You are not an accepted trusted verifier for this estate.",
    };
  }

  const alreadyVoted = params.existingVotes.some(
    (v) =>
      v.verifier_id === params.verifier!.id ||
      v.verifier_user_id === params.verifierUserId
  );
  if (alreadyVoted) {
    return { allowed: false, reason: "Duplicate verification vote rejected." };
  }

  const priorApprovals = params.existingVotes.filter((v) => v.decision === "approve").length;
  const priorRejections = params.existingVotes.filter((v) => v.decision === "reject").length;

  const approveCount = priorApprovals + (params.decision === "approve" ? 1 : 0);
  const rejectCount = priorRejections + (params.decision === "reject" ? 1 : 0);

  // Compute distinct relationship groups among approving verifiers
  const relationshipByVerifierId = new Map<string, string>();
  for (const v of params.estateVerifiers ?? []) {
    relationshipByVerifierId.set(v.id, v.relationship);
  }
  relationshipByVerifierId.set(params.verifier.id, params.verifier.relationship);

  const approvalGroups = new Set<VerifierRelationshipGroup>();
  for (const v of params.existingVotes) {
    if (v.decision === "approve") {
      const rel = relationshipByVerifierId.get(v.verifier_id);
      if (rel) approvalGroups.add(classifyVerifierRelationshipGroup(rel));
    }
  }
  if (params.decision === "approve") {
    approvalGroups.add(classifyVerifierRelationshipGroup(params.verifier.relationship));
  }

  const distinctApprovalGroups = Array.from(approvalGroups);
  const requiredDistinctGroups = params.request.required_approvals_snapshot >= 2 ? 2 : 1;
  const quorumDiversityMet =
    distinctApprovalGroups.length >= requiredDistinctGroups;

  let nextStatus: AccessRequest["status"] = "under_review";
  let approvedAt = params.request.approved_at;
  let waitingPeriodEndsAt = params.request.waiting_period_ends_at;

  if (params.decision === "reject") {
    nextStatus = "rejected";
  } else if (params.decision === "request_more_evidence") {
    nextStatus = "additional_evidence_required";
  } else if (
    approveCount >= params.request.required_approvals_snapshot &&
    quorumDiversityMet
  ) {
    nextStatus = "approved";
    approvedAt = nowIso;
    waitingPeriodEndsAt = new Date(
      nowMs + params.request.waiting_period_hours_snapshot * 3600 * 1000
    ).toISOString();
  }

  return {
    allowed: true,
    data: {
      nextStatus,
      approveCount,
      rejectCount,
      distinctApprovalGroups,
      quorumDiversityMet,
      approvedAt,
      waitingPeriodEndsAt,
    },
  };
}

/**
 * Stage 4: Owner Veto.
 * Estate owner can cancel any pending or approved-waiting request before release.
 */
export function evaluateOwnerVeto(params: {
  estate: Pick<Estate, "id" | "owner_id"> | null;
  request: Pick<AccessRequest, "id" | "estate_id" | "status"> | null;
  actorUserId: string;
  reason: string;
  nowMs?: number;
}): EngineResult<{
  status: "cancelled";
  cancelledByOwnerAt: string;
  cancellationReason: string;
}> {
  if (!params.estate || !params.request || params.request.estate_id !== params.estate.id) {
    return { allowed: false, reason: "Access request not found." };
  }
  if (params.estate.owner_id !== params.actorUserId) {
    return {
      allowed: false,
      reason: "Forbidden: Only the estate owner may veto an emergency access request.",
    };
  }
  if (TERMINAL_REQUEST_STATUSES.has(params.request.status)) {
    return {
      allowed: false,
      reason: `Cannot cancel request in '${params.request.status}' state.`,
    };
  }

  const nowIso = new Date(params.nowMs ?? Date.now()).toISOString();
  return {
    allowed: true,
    data: {
      status: "cancelled",
      cancelledByOwnerAt: nowIso,
      cancellationReason: params.reason,
    },
  };
}

/**
 * Stage 5: Waiting Period & Per-Asset Grant Release.
 * Enforces:
 * - Request must be in 'approved' state
 * - Request must not be expired or vetoed by owner
 * - Waiting period must have elapsed
 * - Beneficiary must still be accepted
 * - Only requested assets with active, non-revoked permissions receive grants
 */
export function evaluateWaitingPeriodRelease(params: {
  request: Pick<
    AccessRequest,
    | "id"
    | "estate_id"
    | "beneficiary_id"
    | "status"
    | "submitted_at"
    | "cancelled_by_owner_at"
    | "waiting_period_ends_at"
  > | null;
  beneficiary: Pick<Beneficiary, "id" | "estate_id" | "status"> | null;
  requestAssetIds: ReadonlyArray<string>;
  beneficiaryPermissions: ReadonlyArray<
    Pick<AssetPermission, "asset_id" | "beneficiary_id" | "permission_level" | "revoked_at">
  >;
  grantDurationDays?: number;
  nowMs?: number;
  maxRequestTtlMs?: number;
}): EngineResult<{
  grantsToIssue: Array<{ asset_id: string; permission_level: PermissionLevel }>;
  grantedAt: string;
  expiresAt: string;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const durationDays = params.grantDurationDays ?? DEFAULT_GRANT_DURATION_DAYS;

  if (!params.request) {
    return { allowed: false, reason: "Access request not found." };
  }
  if (params.request.cancelled_by_owner_at || params.request.status === "cancelled") {
    return { allowed: false, reason: "Request was cancelled by the estate owner." };
  }
  if (isAccessRequestExpired(params.request, nowMs, params.maxRequestTtlMs)) {
    return { allowed: false, reason: "Access request has expired." };
  }
  if (params.request.status !== "approved") {
    return {
      allowed: false,
      reason: `Request must be approved before release (current: ${params.request.status}).`,
    };
  }
  if (
    !params.request.waiting_period_ends_at ||
    !Number.isFinite(Date.parse(params.request.waiting_period_ends_at)) ||
    new Date(params.request.waiting_period_ends_at).getTime() > nowMs
  ) {
    return { allowed: false, reason: "Waiting period has not expired yet." };
  }
  if (
    !params.beneficiary ||
    params.beneficiary.id !== params.request.beneficiary_id ||
    params.beneficiary.estate_id !== params.request.estate_id ||
    params.beneficiary.status !== "accepted"
  ) {
    return {
      allowed: false,
      reason: "Beneficiary is no longer accepted or active.",
    };
  }

  const activePermByAsset = new Map<string, PermissionLevel>();
  for (const p of params.beneficiaryPermissions) {
    if (p.beneficiary_id === params.beneficiary.id && !p.revoked_at) {
      activePermByAsset.set(p.asset_id, p.permission_level);
    }
  }

  const grantsToIssue: Array<{ asset_id: string; permission_level: PermissionLevel }> = [];
  for (const assetId of new Set(params.requestAssetIds)) {
    const level = activePermByAsset.get(assetId);
    if (level) {
      grantsToIssue.push({ asset_id: assetId, permission_level: level });
    }
  }

  if (grantsToIssue.length === 0) {
    return {
      allowed: false,
      reason: "No active asset permissions remain for this request.",
    };
  }

  return {
    allowed: true,
    data: {
      grantsToIssue,
      grantedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + durationDays * 86400 * 1000).toISOString(),
    },
  };
}

/**
 * Stage 6: Missed Check-in Transition.
 * Security invariant: missed check-ins ONLY open a review / verification state
 * and NEVER unlock files or issue access grants.
 */
export function evaluateMissedCheckinTransition(params: {
  estate: Pick<Estate, "id" | "status"> | null;
  settings: Pick<CheckinSettings, "grace_period_days" | "status" | "reminder_sent_count"> | null;
  stage: "missed" | "grace_expired";
  nowMs?: number;
}): EngineResult<{
  nextEstateStatus: "checkin_overdue" | "verification_required";
  nextCheckinStatus: "overdue" | "verification_triggered";
  graceExpiresAt: string;
  nextReminderCount: number;
  unlockFiles: false;
  autoReleasedDocuments: false;
}> {
  const nowMs = params.nowMs ?? Date.now();
  if (!params.estate) {
    return { allowed: false, reason: "Estate not found." };
  }
  if (!params.settings) {
    return { allowed: false, reason: "Check-in settings not initialized." };
  }
  if (params.settings.status === "paused") {
    return {
      allowed: false,
      reason: "Check-in schedule is paused; missed check-in escalation skipped.",
    };
  }

  if (params.stage === "missed") {
    return {
      allowed: true,
      data: {
        nextEstateStatus: "checkin_overdue",
        nextCheckinStatus: "overdue",
        graceExpiresAt: new Date(
          nowMs + params.settings.grace_period_days * 86400 * 1000
        ).toISOString(),
        nextReminderCount: params.settings.reminder_sent_count + 1,
        unlockFiles: false,
        autoReleasedDocuments: false,
      },
    };
  }

  return {
    allowed: true,
    data: {
      nextEstateStatus: "verification_required",
      nextCheckinStatus: "verification_triggered",
      graceExpiresAt: new Date(nowMs - 1000).toISOString(),
      nextReminderCount: params.settings.reminder_sent_count,
      unlockFiles: false,
      autoReleasedDocuments: false,
    },
  };
}

/**
 * Stage 7: Per-File Download / Preview Authorization (Default Deny).
 * Must be re-evaluated on every single download/preview request.
 */
export function evaluateAssetFileAuthorization(params: {
  user: Pick<Profile, "id" | "email" | "platform_role" | "account_status"> | null;
  file: Pick<AssetFile, "id" | "asset_id" | "estate_id" | "preview_safe"> | null;
  asset: Pick<Asset, "id" | "estate_id" | "owner_id"> | null;
  beneficiary: Pick<Beneficiary, "id" | "estate_id" | "user_id" | "email" | "status"> | null;
  permission: Pick<AssetPermission, "asset_id" | "beneficiary_id" | "revoked_at"> | null;
  grant: Pick<
    AccessGrant,
    "asset_id" | "beneficiary_id" | "permission_level" | "status" | "revoked_at" | "expires_at"
  > | null;
  mode: "preview" | "download";
  nowMs?: number;
}): { allowed: boolean; reason?: string; grantExpired?: boolean } {
  const nowMs = params.nowMs ?? Date.now();

  if (!params.user || params.user.account_status !== "active") {
    return { allowed: false, reason: "Unauthorized: Active user session required." };
  }
  if (!params.file) {
    return { allowed: false, reason: "Document not found." };
  }
  if (!params.asset || params.asset.id !== params.file.asset_id || params.asset.estate_id !== params.file.estate_id) {
    return { allowed: false, reason: "Parent asset not found." };
  }

  // Owner always has authorized access to their own encrypted files
  if (params.asset.owner_id === params.user.id) {
    if (params.mode === "preview" && !params.file.preview_safe) {
      return {
        allowed: false,
        reason:
          "Inline preview is disabled for this file type to prevent unsafe execution. Use secure download.",
      };
    }
    return { allowed: true };
  }

  // Administrators and verifiers NEVER bypass asset encryption via role
  if (
    !params.beneficiary ||
    params.beneficiary.user_id !== params.user.id ||
    params.beneficiary.estate_id !== params.file.estate_id ||
    params.beneficiary.status !== "accepted"
  ) {
    return {
      allowed: false,
      reason: "Unauthorized: You are not an accepted beneficiary for this estate.",
    };
  }

  if (
    !params.permission ||
    params.permission.asset_id !== params.asset.id ||
    params.permission.beneficiary_id !== params.beneficiary.id ||
    params.permission.revoked_at !== null
  ) {
    return {
      allowed: false,
      reason: "Unauthorized: This asset was never assigned to you.",
    };
  }

  if (
    !params.grant ||
    params.grant.asset_id !== params.asset.id ||
    params.grant.beneficiary_id !== params.beneficiary.id ||
    params.grant.status !== "active" ||
    params.grant.revoked_at !== null
  ) {
    return {
      allowed: false,
      reason:
        "Locked: Emergency verification and waiting period release have not been granted for this asset.",
    };
  }

  const expiresMs = new Date(params.grant.expires_at).getTime();
  if (Number.isNaN(expiresMs) || expiresMs <= nowMs) {
    return {
      allowed: false,
      grantExpired: true,
      reason: "Locked: Your time-limited access grant has expired.",
    };
  }

  if (params.mode === "download" && params.grant.permission_level === "view") {
    return {
      allowed: false,
      reason: "Your permission level is View-Only; downloading is disabled for this asset.",
    };
  }
  if (params.mode === "preview" && params.grant.permission_level === "download") {
    return {
      allowed: false,
      reason: "Your permission level is Download-Only; inline preview is disabled.",
    };
  }
  if (params.mode === "preview" && !params.file.preview_safe) {
    return {
      allowed: false,
      reason:
        "Inline preview is disabled for this file type to prevent unsafe execution. Use secure download.",
    };
  }

  return { allowed: true };
}

/**
 * Detects accepted verifiers who have not yet voted on an open emergency request
 * after `unresponsiveHours` have elapsed since submission.
 */
export function detectUnresponsiveVerifiers(params: {
  request: Pick<
    AccessRequest,
    "id" | "estate_id" | "requester_user_id" | "status" | "submitted_at"
  >;
  verifiers: ReadonlyArray<
    Pick<TrustedVerifier, "id" | "user_id" | "full_name" | "email" | "relationship" | "status">
  >;
  votes: ReadonlyArray<Pick<VerificationVote, "verifier_id">>;
  unresponsiveHours?: number;
  nowMs?: number;
}): Array<Pick<TrustedVerifier, "id" | "user_id" | "full_name" | "email" | "relationship">> {
  const nowMs = params.nowMs ?? Date.now();
  const thresholdMs =
    (params.unresponsiveHours ?? DEFAULT_VERIFIER_UNRESPONSIVE_HOURS) * 3600 * 1000;

  if (
    !["submitted", "awaiting_verification", "under_review", "additional_evidence_required"].includes(
      params.request.status
    )
  ) {
    return [];
  }

  const submittedMs = new Date(params.request.submitted_at).getTime();
  if (Number.isNaN(submittedMs) || nowMs - submittedMs < thresholdMs) {
    return [];
  }

  const votedIds = new Set(params.votes.map((v) => v.verifier_id));
  return params.verifiers
    .filter(
      (v) =>
        v.status === "accepted" &&
        v.user_id !== null &&
        v.user_id !== params.request.requester_user_id &&
        !votedIds.has(v.id)
    )
    .map(({ id, user_id, full_name, email, relationship }) => ({
      id,
      user_id,
      full_name,
      email,
      relationship,
    }));
}
