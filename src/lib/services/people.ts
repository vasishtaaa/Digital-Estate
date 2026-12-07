import { getDbRepo } from "@/lib/db/repository";
import { generateRandomToken, hashToken } from "@/lib/security/crypto";
import { recordAuditEvent } from "./audit";
import { dispatchNotification } from "./notifications";
import { requireEstateOwner, requireVerifiedEmail } from "./access-control";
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
    throw new Error("You cannot nominate yourself as a beneficiary of your own estate.");
  }

  const repo = getDbRepo();
  const existing = (await repo.listBeneficiariesByEstate(estate.id)).find(
    (b) => b.email.toLowerCase() === email && b.status !== "revoked"
  );
  if (existing) {
    throw new Error("This person is already listed as a beneficiary on this estate.");
  }

  const matchingProfile = await repo.getProfileByEmail(email);
  const beneficiary = await repo.createBeneficiary({
    estate_id: estate.id,
    owner_id: owner.id,
    user_id: matchingProfile?.email_verified ? matchingProfile.id : null,
    full_name: input.fullName,
    email,
    relationship: input.relationship,
    status: "invited",
  });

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
    await dispatchNotification({
      userId: matchingProfile.id,
      userEmail: email,
      estateId: estate.id,
      type: "beneficiary_invitation",
      title: `Beneficiary invitation from ${owner.full_name}`,
      message: `You have been nominated as a beneficiary (${input.relationship}) for "${estate.name}".`,
      actionUrl: invitationUrl,
    });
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
    throw new Error("You cannot appoint yourself as a trusted verifier.");
  }

  const repo = getDbRepo();
  const existing = (await repo.listVerifiersByEstate(estate.id)).find(
    (v) => v.email.toLowerCase() === email && v.status !== "revoked"
  );
  if (existing) {
    throw new Error("This person is already appointed as a trusted verifier.");
  }

  const matchingProfile = await repo.getProfileByEmail(email);
  const verifier = await repo.createVerifier({
    estate_id: estate.id,
    owner_id: owner.id,
    user_id: matchingProfile?.email_verified ? matchingProfile.id : null,
    full_name: input.fullName,
    email,
    relationship: input.relationship,
    status: "invited",
  });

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
    await dispatchNotification({
      userId: matchingProfile.id,
      userEmail: email,
      estateId: estate.id,
      type: "verifier_invitation",
      title: `Trusted Verifier appointment from ${owner.full_name}`,
      message: `You have been invited to serve as an independent Trusted Verifier for "${estate.name}".`,
      actionUrl: invitationUrl,
    });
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
    throw new Error("Invitation not found or invalid token.");
  }
  if (inv.invitee_email.toLowerCase() !== params.user.email.toLowerCase()) {
    throw new Error("Forbidden: This invitation belongs to a different email address.");
  }
  if (inv.status !== "pending") {
    throw new Error(`Invitation has already been ${inv.status}.`);
  }
  if (new Date(inv.expires_at).getTime() <= Date.now()) {
    await repo.updateInvitation(inv.id, { status: "expired" });
    throw new Error("This invitation has expired.");
  }

  const now = new Date().toISOString();
  const nextStatus = params.decision === "accept" ? "accepted" : "declined";
  const updated = (await repo.updateInvitation(inv.id, {
    status: nextStatus,
    responded_at: now,
  }))!;

  if (inv.role_type === "beneficiary") {
    await repo.updateBeneficiary(inv.target_record_id, {
      user_id: params.user.id,
      status: nextStatus,
      accepted_at: params.decision === "accept" ? now : null,
    });
  } else {
    await repo.updateVerifier(inv.target_record_id, {
      user_id: params.user.id,
      status: nextStatus,
      accepted_at: params.decision === "accept" ? now : null,
    });
  }

  const estate = await repo.getEstateById(inv.estate_id);
  if (estate) {
    await dispatchNotification({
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
    throw new Error("Asset does not belong to this estate.");
  }
  const ben = await repo.getBeneficiaryById(input.beneficiaryId);
  if (!ben || ben.estate_id !== estate.id || ben.status === "revoked") {
    throw new Error("Beneficiary is invalid or revoked.");
  }

  const perm = await repo.upsertAssetPermission({
    estate_id: estate.id,
    asset_id: asset.id,
    beneficiary_id: ben.id,
    permission_level: input.permissionLevel,
    granted_by: owner.id,
  });

  if (ben.user_id) {
    await dispatchNotification({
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
  if (!ben) throw new Error("Beneficiary not found.");
  await requireEstateOwner(ben.estate_id, owner);

  const now = new Date().toISOString();
  await repo.updateBeneficiary(ben.id, { status: "revoked", revoked_at: now });

  // Revoke all active asset permissions & access grants for this beneficiary
  const perms = await repo.listAssetPermissionsByBeneficiary(ben.id);
  for (const p of perms) {
    await repo.revokeAssetPermission(p.id);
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
  if (!verifier) throw new Error("Trusted verifier not found.");
  await requireEstateOwner(verifier.estate_id, owner);

  await repo.updateVerifier(verifier.id, {
    status: "revoked",
    revoked_at: new Date().toISOString(),
  });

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
