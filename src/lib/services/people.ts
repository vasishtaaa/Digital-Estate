import { Conflict, Forbidden, NotFound, Validation } from "@/lib/errors";
import { getDbRepo } from "@/lib/db/repository";
import { generateRandomToken, hashToken } from "@/lib/security/crypto";
import { recordAuditEvent } from "./audit";
import { safeDispatch, sendInvitationEmail } from "./notifications";
import { ForbiddenError, requireEstateOwner, requireVerifiedEmail } from "./access-control";
import type {
  AssetPermission,
  Beneficiary,
  Invitation,
  PermissionLevel,
  Profile,
  TrustedVerifier,
} from "@/types/database";

const INVITE_TTL_DAYS = 14;

export async function inviteBeneficiary(
  owner: Profile,
  input: {
    estateId: string;
    fullName: string;
    email: string;
    relationship: string;
  }
): Promise<{ beneficiary: Beneficiary; invitationUrl: string }> {
  const estate = await requireEstateOwner(input.estateId, owner);
  const email = input.email.toLowerCase();
  if (email === owner.email.toLowerCase()) {
    throw new Validation("You cannot nominate yourself as a beneficiary of your own estate.");
  }

  const repo = getDbRepo();
  const existing = (await repo.listBeneficiariesByEstate(estate.id)).find(
    (b) => b.email.toLowerCase() === email
  );
  if (existing && existing.status !== "revoked" && existing.status !== "declined") {
    throw new Conflict("This person is already listed as a beneficiary on this estate.");
  }

  const matchingProfile = await repo.getProfileByEmail(email);
  const details = {
    estate_id: estate.id,
    owner_id: owner.id,
    user_id: matchingProfile?.email_verified ? matchingProfile.id : null,
    full_name: input.fullName,
    email,
    relationship: input.relationship,
    status: "invited" as const,
  };
  if (existing) await repo.cancelPendingInvitationsForTarget(existing.id);
  const beneficiary = existing
    ? await repo.reinviteRole("beneficiaries", existing.id, details)
    : await repo.createBeneficiary(details);
  if (!beneficiary) throw new Conflict("Invitation status changed. Refresh and try again.");

  const rawToken = generateRandomToken(24);
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86400 * 1000).toISOString();
  await repo.createInvitation({
    estate_id: estate.id,
    invited_by: owner.id,
    invitee_email: email,
    invitee_name: input.fullName,
    role_type: "beneficiary",
    target_record_id: beneficiary.id,
    token_hash: hashToken(rawToken),
    status: "pending",
    expires_at: expiresAt,
  });

  const invitationUrl = `/invitations/accept?token=${encodeURIComponent(rawToken)}`;
  if (matchingProfile?.email_verified) {
    await safeDispatch({
      userId: matchingProfile.id,
      userEmail: email,
      estateId: estate.id,
      type: "beneficiary_invitation",
      title: `Beneficiary invitation from ${owner.full_name}`,
      message: `You have been nominated as a beneficiary (${input.relationship}) for "${estate.name}".`,
      actionUrl: invitationUrl,
      sensitive: true,
    });
  } else {
    await sendInvitationEmail(email, input.fullName, "beneficiary", invitationUrl);
  }

  await recordAuditEvent({
    estateId: estate.id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "beneficiary.invite",
    resourceType: "beneficiary",
    resourceId: beneficiary.id,
    status: "success",
    metadata: { inviteeEmail: email },
  });

  return { beneficiary, invitationUrl };
}

export async function inviteTrustedVerifier(
  owner: Profile,
  input: {
    estateId: string;
    fullName: string;
    email: string;
    relationship: string;
  }
): Promise<{ verifier: TrustedVerifier; invitationUrl: string }> {
  const estate = await requireEstateOwner(input.estateId, owner);
  const email = input.email.toLowerCase();
  if (email === owner.email.toLowerCase()) {
    throw new Validation("You cannot appoint yourself as a trusted verifier.");
  }

  const repo = getDbRepo();
  const existing = (await repo.listVerifiersByEstate(estate.id)).find(
    (v) => v.email.toLowerCase() === email
  );
  if (existing && existing.status !== "revoked" && existing.status !== "declined") {
    throw new Conflict("This person is already appointed as a trusted verifier.");
  }

  const matchingProfile = await repo.getProfileByEmail(email);
  const details = {
    estate_id: estate.id,
    owner_id: owner.id,
    user_id: matchingProfile?.email_verified ? matchingProfile.id : null,
    full_name: input.fullName,
    email,
    relationship: input.relationship,
    status: "invited" as const,
  };
  if (existing) await repo.cancelPendingInvitationsForTarget(existing.id);
  const verifier = existing
    ? await repo.reinviteRole("trusted_verifiers", existing.id, details)
    : await repo.createVerifier(details);
  if (!verifier) throw new Conflict("Invitation status changed. Refresh and try again.");

  const rawToken = generateRandomToken(24);
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86400 * 1000).toISOString();
  await repo.createInvitation({
    estate_id: estate.id,
    invited_by: owner.id,
    invitee_email: email,
    invitee_name: input.fullName,
    role_type: "verifier",
    target_record_id: verifier.id,
    token_hash: hashToken(rawToken),
    status: "pending",
    expires_at: expiresAt,
  });

  const invitationUrl = `/invitations/accept?token=${encodeURIComponent(rawToken)}`;
  if (matchingProfile?.email_verified) {
    await safeDispatch({
      userId: matchingProfile.id,
      userEmail: email,
      estateId: estate.id,
      type: "verifier_invitation",
      title: `Trusted Verifier appointment from ${owner.full_name}`,
      message: `You have been invited to serve as an independent Trusted Verifier for "${estate.name}".`,
      actionUrl: invitationUrl,
      sensitive: true,
    });
  } else {
    await sendInvitationEmail(email, input.fullName, "verifier", invitationUrl);
  }

  await recordAuditEvent({
    estateId: estate.id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "verifier.invite",
    resourceType: "trusted_verifier",
    resourceId: verifier.id,
    status: "success",
    metadata: { inviteeEmail: email },
  });

  return { verifier, invitationUrl };
}

export async function respondToInvitation(params: {
  user: Profile;
  invitationId?: string;
  rawToken?: string;
  decision: "accept" | "decline";
}): Promise<Invitation> {
  const repo = getDbRepo();
  requireVerifiedEmail(params.user);
  const inv = params.rawToken
    ? await repo.getInvitationByTokenHash(hashToken(params.rawToken))
    : params.invitationId
      ? await repo.getInvitationById(params.invitationId)
      : null;

  if (!inv) {
    throw new NotFound("Invitation not found or invalid token.");
  }
  if (inv.invitee_email.toLowerCase() !== params.user.email.toLowerCase()) {
    throw new Forbidden("Forbidden: This invitation belongs to a different email address.");
  }
  const target = inv.role_type === "beneficiary"
    ? await repo.getBeneficiaryById(inv.target_record_id)
    : await repo.getVerifierById(inv.target_record_id);
  if (inv.status === "revoked" || !target || target.status === "revoked" ||
      target.estate_id !== inv.estate_id || target.email.toLowerCase() !== params.user.email.toLowerCase()) {
    throw new ForbiddenError("Forbidden: This invitation is no longer valid.");
  }
  if (inv.status !== "pending" || target.status !== "invited") {
    throw new Conflict(`Invitation has already been ${inv.status}.`);
  }
  if (new Date(inv.expires_at).getTime() <= Date.now()) {
    await repo.updateInvitationIfPending(inv.id, "expired", params.user.id);
    throw new Conflict("This invitation has expired.");
  }

  const nextStatus = params.decision === "accept" ? "accepted" : "declined";
  const updated = await repo.updateInvitationIfPending(inv.id, nextStatus, params.user.id);
  if (!updated) throw new Conflict("Invitation has already been answered or expired.");

  const estate = await repo.getEstateById(inv.estate_id);
  if (estate) {
    await safeDispatch({
      userId: estate.owner_id,
      estateId: estate.id,
      type:
        inv.role_type === "beneficiary"
          ? "beneficiary_invitation"
          : "verifier_invitation",
      title: `${inv.invitee_name} ${nextStatus} your ${inv.role_type} invitation`,
      message: `${inv.invitee_name} (${inv.invitee_email}) has ${nextStatus} their ${inv.role_type} role for "${estate.name}".`,
      actionUrl:
        inv.role_type === "beneficiary"
          ? "/dashboard/beneficiaries"
          : "/dashboard/verifiers",
    });
  }

  await recordAuditEvent({
    estateId: inv.estate_id,
    actorId: params.user.id,
    actorEmail: params.user.email,
    actorRole: inv.role_type,
    action: `invitation.${nextStatus}`,
    resourceType: "invitation",
    resourceId: inv.id,
    status: "success",
  });

  return updated;
}

export async function assignAssetPermission(
  owner: Profile,
  input: {
    estateId: string;
    assetId: string;
    beneficiaryId: string;
    permissionLevel: PermissionLevel;
  }
): Promise<AssetPermission> {
  const estate = await requireEstateOwner(input.estateId, owner);
  const repo = getDbRepo();
  const asset = await repo.getAssetById(input.assetId);
  if (!asset || asset.estate_id !== estate.id) {
    throw new Forbidden("Asset does not belong to this estate.");
  }
  const ben = await repo.getBeneficiaryById(input.beneficiaryId);
  if (!ben || ben.estate_id !== estate.id || ben.status === "revoked") {
    throw new Validation("Beneficiary is invalid or revoked.");
  }

  const perm = await repo.upsertAssetPermission({
    estate_id: estate.id,
    asset_id: asset.id,
    beneficiary_id: ben.id,
    permission_level: input.permissionLevel,
    granted_by: owner.id,
  });

  if (ben.user_id) {
    await safeDispatch({
      userId: ben.user_id,
      userEmail: ben.email,
      estateId: estate.id,
      type: "permission_changed",
      title: "Estate asset assignment updated",
      message: `An asset permission (${input.permissionLevel.replaceAll("_", " ")}) was configured for your beneficiary role in "${estate.name}".`,
      actionUrl: "/beneficiary",
    });
  }

  await recordAuditEvent({
    estateId: estate.id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "asset_permission.assign",
    resourceType: "asset_permission",
    resourceId: perm.id,
    status: "success",
    metadata: {
      assetId: asset.id,
      beneficiaryId: ben.id,
      permissionLevel: input.permissionLevel,
    },
  });

  return perm;
}

export async function revokeBeneficiaryRole(owner: Profile, beneficiaryId: string) {
  const repo = getDbRepo();
  const ben = await repo.getBeneficiaryById(beneficiaryId);
  if (!ben) throw new NotFound("Beneficiary not found.");
  await requireEstateOwner(ben.estate_id, owner);

  const now = new Date().toISOString();
  if (!await repo.updateBeneficiaryIfStatus(ben.id, ben.status, { status: "revoked", revoked_at: now })) {
    throw new Error("Unable to revoke beneficiary.");
  }
  await repo.cancelPendingInvitationsForTarget(ben.id);

  // Revoke all active asset permissions & access grants for this beneficiary
  const perms = await repo.listAssetPermissionsByBeneficiary(ben.id);
  for (const p of perms) {
    await repo.revokeAssetPermission(p.id, ben.estate_id);
  }
  const grants = await repo.listAccessGrantsByBeneficiary(ben.id);
  for (const g of grants) {
    if (g.status === "active") {
      await repo.updateAccessGrant(g.id, {
        status: "revoked",
        revoked_at: now,
        revoked_by: owner.id,
      });
    }
  }

  await recordAuditEvent({
    estateId: ben.estate_id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "beneficiary.revoke",
    resourceType: "beneficiary",
    resourceId: ben.id,
    status: "success",
  });
}

export async function revokeVerifierRole(owner: Profile, verifierId: string) {
  const repo = getDbRepo();
  const verifier = await repo.getVerifierById(verifierId);
  if (!verifier) throw new NotFound("Trusted verifier not found.");
  await requireEstateOwner(verifier.estate_id, owner);

  if (!await repo.updateVerifierIfStatus(verifier.id, verifier.status, {
    status: "revoked",
    revoked_at: new Date().toISOString(),
  })) throw new Error("Unable to revoke verifier.");
  await repo.cancelPendingInvitationsForTarget(verifier.id);

  await recordAuditEvent({
    estateId: verifier.estate_id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "verifier.revoke",
    resourceType: "trusted_verifier",
    resourceId: verifier.id,
    status: "success",
  });
}
