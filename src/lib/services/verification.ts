import crypto from "node:crypto";
import { getStorageBuckets } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import { decryptBuffer, encryptBuffer } from "@/lib/security/crypto";
import { validateUploadedFile } from "@/lib/security/file-validation";
import { getEncryptedBlob, putEncryptedBlob } from "@/lib/storage/private-storage";
import {
  DEFAULT_VERIFIER_UNRESPONSIVE_HOURS,
  detectUnresponsiveVerifiers,
  evaluateOwnerVeto,
  validateAccessRequestCreation,
  validateEvidenceUpload,
} from "./access-engine";
import { recordAuditEvent } from "./audit";
import { dispatchNotification } from "./notifications";
import {
  getAcceptedBeneficiaryForEstate,
  getAcceptedVerifierForEstate,
  requireEstateOwner,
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
  const repo = getDbRepo();
  const estate = await repo.getEstateById(input.estateId);
  if (!estate) throw new Error("Estate not found.");

  const ben = await getAcceptedBeneficiaryForEstate(estate.id, user);
  const assignedPerms = ben ? await repo.listAssetPermissionsByBeneficiary(ben.id) : [];

  const check = validateAccessRequestCreation({
    estate,
    beneficiary: ben,
    assignedPermissions: assignedPerms,
    requestedAssetIds: input.assetIds,
  });

  if (!check.allowed) {
    await recordAuditEvent({
      estateId: estate.id,
      actorId: user.id,
      actorEmail: user.email,
      actorRole: ben ? "beneficiary" : "user",
      action: ben
        ? "access_request.unauthorized_asset_attempt"
        : "access_request.submit_denied",
      resourceType: ben ? "asset" : "estate",
      resourceId: input.assetIds[0] ?? estate.id,
      status: "denied",
      metadata: { reason: check.reason },
    });
    throw new Error(check.reason);
  }

  if (!ben) {
    throw new Error("An accepted beneficiary is required for this request.");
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
    check.data.validAssetIds
  );

  // Notify owner immediately (email stub + in-app) so fraudulent requests can be cancelled
  const owner = await repo.getProfileById(estate.owner_id);
  await dispatchNotification({
    userId: estate.owner_id,
    userEmail: owner?.email,
    estateId: estate.id,
    type: "emergency_access_request",
    title: `Emergency access request submitted by ${ben.full_name}`,
    message: `Reason: ${input.reason.replaceAll("_", " ")}. Use "Cancel request" in Emergency Requests to veto if unauthorized.`,
    actionUrl: "/dashboard/requests",
    emailSubject: `[Action Required] Emergency access request on "${estate.name}"`,
    emailBody: `${ben.full_name} submitted an emergency access request (${input.reason.replaceAll("_", " ")}). If you are safe, open /dashboard/requests and click "Cancel request" to veto immediately.`,
  });

  // Notify accepted trusted verifiers
  const verifiers = (await repo.listVerifiersByEstate(estate.id)).filter(
    (v) => v.status === "accepted" && v.user_id
  );
  for (const v of verifiers) {
    await dispatchNotification({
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
  const repo = getDbRepo();
  const req = await repo.getAccessRequestById(params.requestId);
  const evCheck = validateEvidenceUpload({
    request: req,
    actorUserId: params.user.id,
  });
  if (!evCheck.allowed || !req) {
    throw new Error(evCheck.allowed ? "Access request not found." : evCheck.reason);
  }

  const validation = validateUploadedFile(
    params.originalFilename,
    params.mimeType,
    params.plaintextBuffer
  );
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const encrypted = encryptBuffer(
    params.plaintextBuffer,
    `evidence:${req.estate_id}:${req.id}`
  );
  const bucket = getStorageBuckets().evidence;
  const storagePath = `${req.estate_id}/${req.id}/${crypto.randomUUID()}-${validation.data.sanitizedFilename}.enc`;

  await putEncryptedBlob(bucket, storagePath, encrypted.ciphertext);

  const evidence = await repo.createVerificationEvidence({
    access_request_id: req.id,
    estate_id: req.estate_id,
    uploaded_by: params.user.id,
    document_type: params.documentType,
    description: params.description,
    original_filename: params.originalFilename.slice(0, 140),
    mime_type: validation.data.mimeType,
    file_size_bytes: params.plaintextBuffer.length,
    sha256_checksum: encrypted.sha256Plaintext,
    storage_bucket: bucket,
    storage_path: storagePath,
    encryption_iv: encrypted.iv,
    encryption_auth_tag: encrypted.authTag,
    encryption_key_id: encrypted.keyId,
  });

  const estate = await repo.getEstateById(req.estate_id);
  if (estate) {
    const owner = await repo.getProfileById(estate.owner_id);
    await dispatchNotification({
      userId: estate.owner_id,
      userEmail: owner?.email,
      estateId: estate.id,
      type: "emergency_access_request",
      title: `Supporting evidence uploaded (${params.documentType.replaceAll("_", " ")})`,
      message: `A beneficiary uploaded "${evidence.original_filename}" for an active emergency request on "${estate.name}".`,
      actionUrl: "/dashboard/requests",
      emailSubject: `[DigitalEstate] Evidence uploaded on "${estate.name}"`,
      emailBody: `Supporting evidence (${params.documentType.replaceAll("_", " ")}) was uploaded for an emergency access request. Review or cancel at /dashboard/requests.`,
    });
  }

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

  return evidence;
}

export async function decryptAuthorizedEvidence(params: {
  evidenceId: string;
  user: Profile;
}): Promise<{ evidence: VerificationEvidence; plaintext: Buffer }> {
  const repo = getDbRepo();
  const ev = await repo.getVerificationEvidenceById(params.evidenceId);
  if (!ev) throw new Error("Evidence record not found.");
  const estate = await repo.getEstateById(ev.estate_id);
  if (!estate) throw new Error("Estate not found.");

  const isOwner = estate.owner_id === params.user.id;
  const isUploader = ev.uploaded_by === params.user.id;
  const isVerifier = Boolean(
    await getAcceptedVerifierForEstate(ev.estate_id, params.user)
  );

  if (!isOwner && !isUploader && !isVerifier) {
    await recordAuditEvent({
      estateId: ev.estate_id,
      actorId: params.user.id,
      actorEmail: params.user.email,
      actorRole: params.user.platform_role,
      action: "evidence.download_denied",
      resourceType: "verification_evidence",
      resourceId: ev.id,
      status: "denied",
    });
    throw new Error("Unauthorized: Only estate reviewers may inspect private evidence.");
  }

  const ciphertext = await getEncryptedBlob(ev.storage_bucket, ev.storage_path);
  const plaintext = decryptBuffer(
    ciphertext,
    ev.encryption_iv,
    ev.encryption_auth_tag,
    `evidence:${ev.estate_id}:${ev.access_request_id}`,
    ev.encryption_key_id
  );

  await recordAuditEvent({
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
  const repo = getDbRepo();
  const res = await repo.castVerificationVoteAtomic({
    requestId: params.requestId,
    verifierUserId: params.verifierUser.id,
    decision: params.decision,
    comment: params.comment,
  });

  const estate = await repo.getEstateById(res.request.estate_id);
  const requester = await repo.getProfileById(res.request.requester_user_id);

  if (estate) {
    const owner = await repo.getProfileById(estate.owner_id);
    await dispatchNotification({
      userId: estate.owner_id,
      userEmail: owner?.email,
      estateId: estate.id,
      type:
        params.decision === "reject"
          ? "verification_rejection"
          : "verification_approval",
      title: `Verifier decision recorded: ${params.decision.replaceAll("_", " ")}`,
      message: `${params.verifierUser.full_name} voted '${params.decision}' on an emergency request (${res.approveCount}/${res.request.required_approvals_snapshot} approvals).`,
      actionUrl: "/dashboard/requests",
      emailSubject: `[DigitalEstate] Verifier voted '${params.decision}' on "${estate.name}"`,
      emailBody: `${params.verifierUser.full_name} (${params.decision}) reviewed an emergency request (${res.approveCount}/${res.request.required_approvals_snapshot} approvals). Status: ${res.request.status}.`,
    });

    if (res.request.status === "approved") {
      await dispatchNotification({
        userId: estate.owner_id,
        userEmail: owner?.email,
        estateId: estate.id,
        type: "emergency_access_request",
        title: "Waiting period started — Cancel request to veto release",
        message: `Quorum approvals met for "${estate.name}". Waiting period ends ${res.request.waiting_period_ends_at ?? "soon"}. Click "Cancel request" to block release if you are safe.`,
        actionUrl: "/dashboard/requests",
        emailSubject: `[URGENT] Waiting period active on "${estate.name}" — Cancel request if safe`,
        emailBody: `Multi-person verifier quorum was reached. Assets will become eligible for release after ${res.request.waiting_period_ends_at}. Open /dashboard/requests and click "Cancel request" to veto.`,
      });
    }
  }

  if (requester) {
    await dispatchNotification({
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

  await recordAuditEvent({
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
  if (!req) throw new Error("Access request not found.");
  const estate = await requireEstateOwner(req.estate_id, params.owner);

  const veto = evaluateOwnerVeto({
    estate,
    request: req,
    actorUserId: params.owner.id,
    reason: params.reason,
  });
  if (!veto.allowed) {
    throw new Error(veto.reason);
  }

  const updated = (await repo.updateAccessRequest(req.id, {
    status: veto.data.status,
    cancelled_by_owner_at: veto.data.cancelledByOwnerAt,
    cancellation_reason: veto.data.cancellationReason,
  }))!;

  const requester = await repo.getProfileById(req.requester_user_id);
  await dispatchNotification({
    userId: req.requester_user_id,
    userEmail: requester?.email,
    estateId: req.estate_id,
    type: "verification_rejection",
    title: "Emergency access request cancelled by estate owner",
    message: `The estate owner cancelled this request. Reason: ${params.reason}`,
    actionUrl: "/beneficiary",
  });

  await dispatchNotification({
    userId: params.owner.id,
    userEmail: params.owner.email,
    estateId: req.estate_id,
    type: "verification_rejection",
    title: "Emergency access request vetoed",
    message: `You cancelled the emergency request on "${estate.name}". Access release is permanently blocked.`,
    actionUrl: "/dashboard/requests",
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
  forceExpireWaitingPeriodForDemo?: boolean;
}): Promise<{ request: AccessRequest; grantedCount: number }> {
  const repo = getDbRepo();
  const req = await repo.getAccessRequestById(params.requestId);
  if (!req) throw new Error("Access request not found.");

  // Verify caller is authorized (either requester, estate owner, or accepted verifier)
  const estate = await repo.getEstateById(req.estate_id);
  const isOwner = estate?.owner_id === params.actor.id;
  const isRequester = req.requester_user_id === params.actor.id;
  const isVerifier = Boolean(
    await getAcceptedVerifierForEstate(req.estate_id, params.actor)
  );
  if (!isOwner && !isRequester && !isVerifier && !params.forceExpireWaitingPeriodForDemo) {
    throw new Error("Forbidden: Unauthorized to finalize access release.");
  }

  if (params.forceExpireWaitingPeriodForDemo) {
    await repo.updateAccessRequest(req.id, {
      waiting_period_ends_at: new Date(Date.now() - 1000).toISOString(),
    });
  }

  const result = await repo.finalizeWaitingPeriodReleaseAtomic({
    requestId: req.id,
    grantDurationDays: 30,
  });

  const requester = await repo.getProfileById(req.requester_user_id);
  if (requester) {
    await dispatchNotification({
      userId: requester.id,
      userEmail: requester.email,
      estateId: req.estate_id,
      type: "access_granted",
      title: "Authorized asset access granted",
      message: `Multi-person verification and waiting period completed. ${result.grantedCount} authorized asset(s) are now unlocked for 30 days.`,
      actionUrl: "/beneficiary",
    });
  }

  if (estate) {
    const owner = await repo.getProfileById(estate.owner_id);
    await dispatchNotification({
      userId: estate.owner_id,
      userEmail: owner?.email,
      estateId: estate.id,
      type: "access_granted",
      title: "Emergency access released to beneficiary",
      message: `Waiting period completed for "${estate.name}". ${result.grantedCount} authorized asset(s) were granted to ${requester?.full_name ?? "the beneficiary"}.`,
      actionUrl: "/dashboard/requests",
    });
  }

  await recordAuditEvent({
    estateId: req.estate_id,
    actorId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.platform_role,
    action: params.forceExpireWaitingPeriodForDemo
      ? "demo.simulate_waiting_period_and_release"
      : "access_request.release_granted",
    resourceType: "access_request",
    resourceId: req.id,
    status: "success",
    metadata: { grantedCount: result.grantedCount },
  });

  return result;
}

export async function revokeActiveAccessGrant(owner: Profile, grantId: string) {
  const repo = getDbRepo();
  const grants = await repo.listAccessGrantsByEstate(
    (await repo.listEstatesByOwner(owner.id))[0]?.id ?? ""
  );
  const grant = grants.find((g) => g.id === grantId);
  if (!grant) {
    throw new Error("Access grant not found in your estate.");
  }
  await requireEstateOwner(grant.estate_id, owner);

  await repo.updateAccessGrant(grant.id, {
    status: "revoked",
    revoked_at: new Date().toISOString(),
    revoked_by: owner.id,
  });

  const ben = await repo.getBeneficiaryById(grant.beneficiary_id);
  if (ben?.user_id) {
    await dispatchNotification({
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

/**
 * Checks open emergency requests for unresponsive accepted verifiers and
 * dispatches a deduplicated in-app + email-stub alert to the estate owner.
 */
export async function checkAndAlertUnresponsiveVerifiers(
  estateId: string,
  options?: { unresponsiveHours?: number; nowMs?: number }
): Promise<
  Array<{
    requestId: string;
    unresponsiveVerifiers: Array<{
      id: string;
      full_name: string;
      email: string;
      relationship: string;
    }>;
  }>
> {
  const repo = getDbRepo();
  const estate = await repo.getEstateById(estateId);
  if (!estate) return [];

  const [requests, verifiers, existingNotifications, owner] = await Promise.all([
    repo.listAccessRequestsByEstate(estateId),
    repo.listVerifiersByEstate(estateId),
    repo.listNotificationsByUser(estate.owner_id),
    repo.getProfileById(estate.owner_id),
  ]);

  const findings: Array<{
    requestId: string;
    unresponsiveVerifiers: Array<{
      id: string;
      full_name: string;
      email: string;
      relationship: string;
    }>;
  }> = [];

  for (const req of requests) {
    const votes = await repo.listVerificationVotesByRequest(req.id);
    const unresponsive = detectUnresponsiveVerifiers({
      request: req,
      verifiers,
      votes,
      unresponsiveHours: options?.unresponsiveHours ?? DEFAULT_VERIFIER_UNRESPONSIVE_HOURS,
      nowMs: options?.nowMs,
    });
    if (unresponsive.length === 0) continue;

    findings.push({
      requestId: req.id,
      unresponsiveVerifiers: unresponsive.map((v) => ({
        id: v.id,
        full_name: v.full_name,
        email: v.email,
        relationship: v.relationship,
      })),
    });

    const alertMarker = `request:${req.id}`;
    const alreadyAlerted = existingNotifications.some(
      (n) =>
        n.estate_id === estateId &&
        n.title.startsWith("Verifier unresponsive alert") &&
        n.message.includes(alertMarker)
    );
    if (!alreadyAlerted) {
      const names = unresponsive.map((v) => `${v.full_name} (${v.relationship})`).join(", ");
      await dispatchNotification({
        userId: estate.owner_id,
        userEmail: owner?.email,
        estateId: estate.id,
        type: "suspicious_activity",
        title: "Verifier unresponsive alert",
        message: `No verification vote recorded after ${options?.unresponsiveHours ?? DEFAULT_VERIFIER_UNRESPONSIVE_HOURS}h for ${alertMarker}. Pending verifiers: ${names}.`,
        actionUrl: "/dashboard/verifiers",
        emailSubject: `[DigitalEstate] Unresponsive verifier alert for "${estate.name}"`,
        emailBody: `An emergency request (${alertMarker}) has not received responses from: ${names}. Consider appointing an additional trusted verifier or following up.`,
      });

      await recordAuditEvent({
        estateId: estate.id,
        actorId: estate.owner_id,
        actorEmail: owner?.email ?? "system",
        actorRole: "system",
        action: "verifier.unresponsive_alert",
        resourceType: "access_request",
        resourceId: req.id,
        status: "success",
        metadata: { unresponsiveCount: unresponsive.length },
      });
    }
  }

  return findings;
}
