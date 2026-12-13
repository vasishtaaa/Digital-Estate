import {
  DEFAULT_GRANT_DURATION_DAYS,
  DEFAULT_REQUEST_TTL_MS,
  evaluateOwnerVeto,
  evaluateVerificationVote,
  evaluateWaitingPeriodRelease,
  validateAccessRequestCreation,
  validateEvidenceUpload,
} from "./access-engine";
import { Conflict, Forbidden, NotFound, Validation } from "@/lib/errors";
import { scanUpload } from "@/lib/security/scan-upload";
import { storeReservedUpload } from "@/lib/storage/reserved-upload";
import crypto from "node:crypto";
import { getStorageBuckets } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import { decryptBuffer, encryptBuffer } from "@/lib/security/crypto";
import { validateUploadedFile } from "@/lib/security/file-validation";
import { getEncryptedBlob } from "@/lib/storage/private-storage";
import { recordAuditEvent, recordAuditEventStrict } from "./audit";
import { safeDispatch } from "./notifications";
import {
  getAcceptedBeneficiaryForEstate,
  getAcceptedVerifierForEstate,
  requireEstateOwner,
  requireVerifiedEmail,
} from "./access-control";
import type {
  AccessRequest,
  EvidenceDocumentType,
  Profile,
  VerificationDecision,
  VerificationEvidence,
} from "@/types/database";

export async function submitEmergencyAccessRequest(
  user: Profile,
  input: {
    estateId: string;
    reason: AccessRequest["reason"];
    explanation: string;
    assetIds: string[];
  }
): Promise<AccessRequest> {
  requireVerifiedEmail(user);
  const repo = getDbRepo();
  const estate = await repo.getEstateById(input.estateId);
  if (!estate) throw new NotFound("Estate not found.");

  const ben = await getAcceptedBeneficiaryForEstate(estate.id, user);
  if (!ben) {
    await recordAuditEvent({
      estateId: estate.id,
      actorId: user.id,
      actorEmail: user.email,
      actorRole: "user",
      action: "access_request.submit_denied",
      resourceType: "estate",
      resourceId: estate.id,
      status: "denied",
      metadata: { reason: "not_accepted_beneficiary" },
    });
    throw new Forbidden("Unauthorized: Only accepted beneficiaries of this estate can submit emergency requests.");
  }

  // Strictly validate that every requested asset was assigned to THIS beneficiary
  const assignedPerms = await repo.listAssetPermissionsByBeneficiary(ben.id);
  const decision = validateAccessRequestCreation({
    estate, beneficiary: ben, assignedPermissions: assignedPerms, requestedAssetIds: input.assetIds,
  });
  if (!decision.allowed) {
    await recordAuditEvent({
      estateId: estate.id,
      actorId: user.id,
      actorEmail: user.email,
      actorRole: "beneficiary",
      action: "access_request.unauthorized_asset_attempt",
      resourceType: "estate",
      resourceId: estate.id,
      status: "denied",
      metadata: { requestedCount: input.assetIds.length },
    });
    throw new Forbidden(decision.reason);
  }

  const checkin = await repo.getCheckinSettingsByEstate(estate.id);
  const req = await repo.createAccessRequestWithAssets(
    {
      estate_id: estate.id,
      beneficiary_id: ben.id,
      requester_user_id: user.id,
      reason: input.reason,
      explanation: input.explanation,
      status: "awaiting_verification",
      required_approvals_snapshot: checkin?.required_verifier_approvals ?? 2,
      waiting_period_hours_snapshot: checkin?.waiting_period_hours ?? 48,
      submitted_at: new Date().toISOString(),
    },
    decision.data.validAssetIds
  );

  // Notify owner immediately so fraudulent requests can be cancelled
  await safeDispatch({
    userId: estate.owner_id,
    emailProfile: true,
    emailSubject: "DigitalEstate — Review a new emergency access request",
    estateId: estate.id,
    type: "emergency_access_request",
    title: `Emergency access request submitted by ${ben.full_name}`,
    message: `Reason: ${input.reason.replaceAll("_", " ")}. Review or cancel immediately if unauthorized.`,
    actionUrl: "/dashboard/requests",
  });

  // Notify accepted trusted verifiers
  const verifiers = (await repo.listVerifiersByEstate(estate.id)).filter(
    (v) => v.status === "accepted" && v.user_id
  );
  for (const v of verifiers) {
    await safeDispatch({
      userId: v.user_id!,
      userEmail: v.email,
      estateId: estate.id,
      type: "emergency_access_request",
      title: `Verification requested for "${estate.name}"`,
      message: `${ben.full_name} submitted an emergency access request requiring ${req.required_approvals_snapshot} independent verifier approvals.`,
      actionUrl: "/verifier",
    });
  }

  await recordAuditEvent({
    estateId: estate.id,
    actorId: user.id,
    actorEmail: user.email,
    actorRole: "beneficiary",
    action: "access_request.submit",
    resourceType: "access_request",
    resourceId: req.id,
    status: "success",
    metadata: { requestedAssetCount: input.assetIds.length },
  });

  return req;
}

export async function uploadVerificationEvidence(params: {
  user: Profile;
  requestId: string;
  documentType: EvidenceDocumentType;
  description: string;
  originalFilename: string;
  mimeType: string;
  plaintextBuffer: Buffer;
}): Promise<VerificationEvidence> {
  requireVerifiedEmail(params.user);
  const repo = getDbRepo();
  const req = await repo.getAccessRequestById(params.requestId);
  if (!req) throw new NotFound("Access request not found.");
  if (req.requester_user_id !== params.user.id) {
    throw new Forbidden("Only the requesting beneficiary may upload supporting evidence.");
  }

  const upload = validateEvidenceUpload({ request: req, actorUserId: params.user.id });
  if (!upload.allowed) throw new Conflict(upload.reason);
  if (params.description.length > 500) throw new Validation("Evidence description exceeds 500 characters.");
  const validation = validateUploadedFile(
    params.originalFilename,
    params.mimeType,
    params.plaintextBuffer
  );
  if (!validation.ok) {
    throw new Validation(validation.error);
  }

  await scanUpload(params.plaintextBuffer);
  const evidenceId = crypto.randomUUID();
  const encrypted = encryptBuffer(
    params.plaintextBuffer,
    `evidence:${req.estate_id}:${req.id}`, evidenceId
  );
  const bucket = getStorageBuckets().evidence;
  const storagePath = `${req.estate_id}/${req.id}/${crypto.randomUUID()}-${validation.data.sanitizedFilename}.enc`;

  const evidence = await storeReservedUpload(req.estate_id, bucket, storagePath, encrypted.ciphertext, () => repo.createVerificationEvidence({
    id: evidenceId,
    access_request_id: req.id,
    estate_id: req.estate_id,
    uploaded_by: params.user.id,
    document_type: params.documentType,
    description: params.description,
    original_filename: validation.data.sanitizedFilename,
    mime_type: validation.data.mimeType,
    file_size_bytes: params.plaintextBuffer.length,
    sha256_checksum: encrypted.checksum,
    storage_bucket: bucket,
    storage_path: storagePath,
    encryption_iv: encrypted.iv,
    encryption_auth_tag: encrypted.authTag,
    encryption_key_id: encrypted.keyId,
  }), () => repo.getVerificationEvidenceById(evidenceId));

  await recordAuditEvent({
    estateId: req.estate_id,
    actorId: params.user.id,
    actorEmail: params.user.email,
    actorRole: "beneficiary",
    action: "evidence.upload",
    resourceType: "verification_evidence",
    resourceId: evidence.id,
    status: "success",
    metadata: { requestId: req.id, documentType: params.documentType },
  });

  const estate = await repo.getEstateById(req.estate_id);
  if (estate) {
    await safeDispatch({
      userId: estate.owner_id,
      emailProfile: true,
      estateId: estate.id,
      type: "emergency_access_request",
      title: "New evidence uploaded",
      message: "A beneficiary added evidence to an emergency access request. Sign in to review it.",
      actionUrl: "/dashboard/requests",
    });
  }
  return evidence;
}

export async function decryptAuthorizedEvidence(params: {
  evidenceId: string;
  user: Profile;
}): Promise<{ evidence: VerificationEvidence; plaintext: Buffer }> {
  const repo = getDbRepo();
  const ev = await repo.getVerificationEvidenceById(params.evidenceId);
  if (!ev) throw new NotFound("Evidence record not found.");
  const estate = await repo.getEstateById(ev.estate_id);
  if (!estate) throw new NotFound("Estate not found.");

  const isOwner = estate.owner_id === params.user.id;
  const isUploader = params.user.email_verified && ev.uploaded_by === params.user.id;
  const isVerifier = Boolean(
    await getAcceptedVerifierForEstate(ev.estate_id, params.user)
  );

  if (!isOwner && !isUploader && !isVerifier) {
    await recordAuditEventStrict({
      estateId: ev.estate_id,
      actorId: params.user.id,
      actorEmail: params.user.email,
      actorRole: params.user.platform_role,
      action: "evidence.download_denied",
      resourceType: "verification_evidence",
      resourceId: ev.id,
      status: "denied",
    });
    throw new Forbidden("Unauthorized: Only estate reviewers may inspect private evidence.");
  }

  const ciphertext = await getEncryptedBlob(ev.storage_bucket, ev.storage_path);
  const plaintext = decryptBuffer(
    ciphertext,
    ev.encryption_iv,
    ev.encryption_auth_tag,
    `evidence:${ev.estate_id}:${ev.access_request_id}`, ev.encryption_key_id, ev.id
  );

  await recordAuditEventStrict({
    estateId: ev.estate_id,
    actorId: params.user.id,
    actorEmail: params.user.email,
    actorRole: isOwner ? "owner" : isVerifier ? "verifier" : "beneficiary",
    action: "evidence.download",
    resourceType: "verification_evidence",
    resourceId: ev.id,
    status: "success",
  });

  return { evidence: ev, plaintext };
}

export async function submitVerifierDecision(params: {
  verifierUser: Profile;
  requestId: string;
  decision: VerificationDecision;
  comment: string;
}): Promise<{ request: AccessRequest; approveCount: number; rejectCount: number }> {
  requireVerifiedEmail(params.verifierUser);
  const repo = getDbRepo();
  await recordAuditEventStrict({
    actorId: params.verifierUser.id, actorEmail: params.verifierUser.email, actorRole: params.verifierUser.platform_role,
    action: "access_request.vote_attempt", resourceType: "access_request", resourceId: params.requestId, status: "success",
  });
  const request = await repo.getAccessRequestById(params.requestId);
  if (!request) throw new NotFound("Access request not found.");
  const verifier = await getAcceptedVerifierForEstate(request.estate_id, params.verifierUser);
  if (!verifier) throw new Forbidden("Only accepted verifiers may vote.");
  const eligibility = evaluateVerificationVote({
    request, verifier, verifierUserId: params.verifierUser.id,
    existingVotes: await repo.listVerificationVotesByRequest(request.id),
    decision: params.decision,
  });
  if (!eligibility.allowed) throw new Conflict(eligibility.reason);
  // Count current, accepted voters and commit the outcome in one database transaction.
  const res = await repo.castVerificationVoteAtomic({
    requestId: params.requestId,
    verifierUserId: params.verifierUser.id,
    decision: params.decision,
    comment: params.comment,
  });

  const estate = await repo.getEstateById(res.request.estate_id);
  const requester = await repo.getProfileById(res.request.requester_user_id);

  if (estate) {
    const deadline = res.request.status === "approved" && res.request.waiting_period_ends_at;
    await safeDispatch({
      userId: estate.owner_id,
      emailProfile: true,
      emailSubject: deadline ? "DigitalEstate — Emergency access approved. Review now" : undefined,
      estateId: estate.id,
      type:
        params.decision === "reject"
          ? "verification_rejection"
          : "verification_approval",
      title: `Verifier decision recorded: ${params.decision.replaceAll("_", " ")}`,
      message: deadline
        ? `Access can be released from ${deadline}. Cancel the request before release if unauthorized.`
        : `${params.verifierUser.full_name} voted '${params.decision}' on an emergency request (${res.approveCount}/${res.request.required_approvals_snapshot} approvals).`,
      actionUrl: "/dashboard/requests",
    });
  }

  if (requester) {
    await safeDispatch({
      userId: requester.id,
      userEmail: requester.email,
      estateId: res.request.estate_id,
      type:
        params.decision === "reject"
          ? "verification_rejection"
          : "verification_approval",
      title: `Emergency request status: ${res.request.status.replaceAll("_", " ")}`,
      message: `A trusted verifier submitted a decision (${res.approveCount}/${res.request.required_approvals_snapshot} approvals).`,
      actionUrl: "/beneficiary",
    });
  }

  await recordAuditEventStrict({
    estateId: res.request.estate_id,
    actorId: params.verifierUser.id,
    actorEmail: params.verifierUser.email,
    actorRole: "verifier",
    action: `verification.vote_${params.decision}`,
    resourceType: "access_request",
    resourceId: res.request.id,
    status: "success",
    metadata: {
      newStatus: res.request.status,
      approveCount: res.approveCount,
      required: res.request.required_approvals_snapshot,
    },
  });

  return res;
}

export async function ownerCancelAccessRequest(params: {
  owner: Profile;
  requestId: string;
  reason: string;
}): Promise<AccessRequest> {
  const repo = getDbRepo();
  const req = await repo.getAccessRequestById(params.requestId);
  if (!req) throw new NotFound("Access request not found.");
  const estate = await requireEstateOwner(req.estate_id, params.owner);
  const veto = evaluateOwnerVeto({ estate, request: req, actorUserId: params.owner.id, reason: params.reason });
  if (!veto.allowed) throw new Conflict(veto.reason);

  const updated = await repo.cancelAccessRequestAtomic(req.id, params.owner.id, veto.data.cancellationReason);

  await safeDispatch({
    userId: req.requester_user_id,
    estateId: req.estate_id,
    type: "verification_rejection",
    title: "Emergency access request cancelled by estate owner",
    message: `The estate owner cancelled this request. Reason: ${params.reason}`,
    actionUrl: "/beneficiary",
  });

  await recordAuditEvent({
    estateId: req.estate_id,
    actorId: params.owner.id,
    actorEmail: params.owner.email,
    actorRole: "owner",
    action: "access_request.owner_cancel",
    resourceType: "access_request",
    resourceId: req.id,
    status: "success",
  });

  return updated;
}

export async function releaseApprovedAccessRequest(params: {
  actor: Profile;
  requestId: string;
}): Promise<{ request: AccessRequest; grantedCount: number }> {
  const repo = getDbRepo();
  const req = await repo.getAccessRequestById(params.requestId);
  if (!req) throw new NotFound("Access request not found.");

  // Verify caller is authorized (either requester, estate owner, or accepted verifier)
  const estate = await repo.getEstateById(req.estate_id);
  const isOwner = estate?.owner_id === params.actor.id;
  const isRequester = req.requester_user_id === params.actor.id;
  const isVerifier = Boolean(
    await getAcceptedVerifierForEstate(req.estate_id, params.actor)
  );
  if (!isOwner && !isRequester && !isVerifier) {
    throw new Forbidden("Forbidden: Unauthorized to finalize access release.");
  }

  await recordAuditEventStrict({
    actorId: params.actor.id, actorEmail: params.actor.email, actorRole: params.actor.platform_role,
    action: "access_request.release_attempt", resourceType: "access_request", resourceId: req.id, status: "success",
  });
  const [beneficiary, requestAssetIds, beneficiaryPermissions] = await Promise.all([
    repo.getBeneficiaryById(req.beneficiary_id),
    repo.listRequestAssetIds(req.id),
    repo.listAssetPermissionsByBeneficiary(req.beneficiary_id),
  ]);
  const release = evaluateWaitingPeriodRelease({
    request: req, beneficiary, requestAssetIds, beneficiaryPermissions,
    // A configured wait can itself last 30 days. Exclude it from the open request lifetime.
    maxRequestTtlMs: DEFAULT_REQUEST_TTL_MS + req.waiting_period_hours_snapshot * 3600000,
  });
  if (!release.allowed) throw new Conflict(release.reason);
  const result = await repo.finalizeWaitingPeriodReleaseAtomic({
    requestId: req.id,
    grantDurationDays: DEFAULT_GRANT_DURATION_DAYS,
  });

  const requester = await repo.getProfileById(req.requester_user_id);
  if (requester) {
    await safeDispatch({
      userId: requester.id,
      userEmail: requester.email,
      estateId: req.estate_id,
      type: "access_granted",
      title: "Authorized asset access granted",
      message: `Multi-person verification and waiting period completed. ${result.grantedCount} authorized asset(s) are now unlocked for 30 days.`,
      actionUrl: "/beneficiary",
    });
  }

  await recordAuditEventStrict({
    estateId: req.estate_id,
    actorId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.platform_role,
    action: "access_request.release_granted",
    resourceType: "access_request",
    resourceId: req.id,
    status: "success",
    metadata: { grantedCount: result.grantedCount },
  });

  return result;
}

export async function revokeActiveAccessGrant(owner: Profile, grantId: string) {
  const repo = getDbRepo();
  const grant = await repo.getAccessGrantById(grantId);
  if (!grant) {
    throw new NotFound("Access grant not found in your estate.");
  }
  await requireEstateOwner(grant.estate_id, owner);

  await repo.updateAccessGrant(grant.id, {
    status: "revoked",
    revoked_at: new Date().toISOString(),
    revoked_by: owner.id,
  });

  const ben = await repo.getBeneficiaryById(grant.beneficiary_id);
  if (ben?.user_id) {
    await safeDispatch({
      userId: ben.user_id,
      userEmail: ben.email,
      estateId: grant.estate_id,
      type: "permission_changed",
      title: "Access grant revoked by estate owner",
      message: "Your released access grant for an asset was revoked by the estate owner.",
      actionUrl: "/beneficiary",
    });
  }

  await recordAuditEvent({
    estateId: grant.estate_id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "access_grant.revoke",
    resourceType: "access_grant",
    resourceId: grant.id,
    status: "success",
  });
}
