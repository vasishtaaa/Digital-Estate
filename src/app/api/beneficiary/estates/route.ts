import { enforceIdentityLimit } from "@/lib/api/http";
import { jsonOk, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { decryptLegacyMessageForUser } from "@/lib/services/legacy";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;
  const throttled = await enforceIdentityLimit("decrypt", auth.user.id, 30, 60000);
  if (throttled) return throttled;

  const repo = getDbRepo();
  const memberships = auth.user.email_verified ? await repo.listBeneficiariesByUser(auth.user.id) : [];

  const estates = await Promise.all(
    memberships.map(async (m) => {
      const estate = await repo.getEstateById(m.estate_id);
      if (!estate) return null;
      const owner = await repo.getProfileById(estate.owner_id);
      const perms =
        m.status === "accepted"
          ? await repo.listAssetPermissionsByBeneficiary(m.id)
          : [];
      const grants =
        m.status === "accepted"
          ? await repo.listAccessGrantsByBeneficiary(m.id)
          : [];
      const activeGrants = grants.filter(
        (g) =>
          g.status === "active" &&
          !g.revoked_at &&
          new Date(g.expires_at).getTime() > Date.now()
      );

      // Only expose metadata for assets explicitly assigned to THIS beneficiary
      const assignedAssets = await Promise.all(
        perms.map(async (p) => {
          const asset = await repo.getAssetById(p.asset_id);
          if (!asset) return null;
          const activeGrant = activeGrants.find((g) => g.asset_id === asset.id);
          const files = activeGrant
            ? await repo.listAssetFilesByAsset(asset.id)
            : [];
          return {
            id: asset.id,
            name: asset.name,
            category: asset.category,
            institution_name: activeGrant ? asset.institution_name : "Locked until release",
            masked_reference: activeGrant ? asset.masked_reference : "Locked",
            description: activeGrant ? asset.description : "Protected until verification completes",
            access_conditions: asset.access_conditions,
            permission_level: p.permission_level,
            is_released: Boolean(activeGrant),
            grant_expires_at: activeGrant?.expires_at ?? null,
            files: files.map((f) => ({
              id: f.id,
              sanitized_filename: f.sanitized_filename,
              mime_type: f.mime_type,
              file_size_bytes: f.file_size_bytes,
              preview_safe: f.preview_safe,
            })),
          };
        })
      );

      const releasedMessagesRaw =
        m.status === "accepted"
          ? await repo.listLegacyMessagesForBeneficiary(m.id)
          : [];
      const releasedMessages = await Promise.all(
        releasedMessagesRaw.map(async (lm) => {
          const dec = await decryptLegacyMessageForUser(auth.user, lm.id);
          return {
            id: lm.id,
            title: lm.title,
            body: dec.plaintextBody,
            attachment_filename: lm.attachment_filename,
            created_at: lm.created_at,
          };
        })
      );

      return {
        beneficiaryId: m.id,
        membershipStatus: m.status,
        relationship: m.relationship,
        estateId: estate.id,
        estateName: estate.name,
        estateStatus: estate.status,
        ownerName: owner?.full_name ?? "Estate Owner",
        assignedAssets: assignedAssets.filter(Boolean),
        releasedMessages,
      };
    })
  );

  return jsonOk({ estates: estates.filter(Boolean) });
}
