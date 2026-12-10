import { jsonOk, requireApiAuth, toErrorResponse } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { decryptMetadata } from "@/lib/security/asset-metadata";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;
  if (!auth.user.email_verified) return jsonOk({ estates: [] });
  const repo = getDbRepo();
  const [members, assets, files, messages] = await Promise.allSettled([
    repo.beneficiarySummary("beneficiary_estate_summary", auth.user.id),
    repo.beneficiarySummary("beneficiary_asset_summary", auth.user.id),
    repo.beneficiarySummary("beneficiary_file_summary", auth.user.id),
    repo.beneficiarySummary("beneficiary_message_summary", auth.user.id),
  ]);
  if (members.status === "rejected") return toErrorResponse(members.reason);
  const byAsset = Map.groupBy(files.status === "fulfilled" ? files.value : [], f => f.beneficiary_id + ":" + f.asset_id);
  const byMember = Map.groupBy(assets.status === "fulfilled" ? assets.value : [], a => a.beneficiary_id);
  const letters = Map.groupBy(messages.status === "fulfilled" ? messages.value : [], m => m.beneficiary_id);
  let partial = [assets, files, messages].some(result => result.status === "rejected");
  const estates = members.value.map(m => ({
    beneficiaryId: m.beneficiary_id, membershipStatus: m.membership_status, relationship: m.relationship,
    estateId: m.estate_id, estateName: m.estate_name, estateStatus: m.estate_status, ownerName: m.owner_name,
    releasedMessages: m.membership_status !== "accepted" ? [] : (letters.get(m.beneficiary_id) ?? [])
      .map(({ id, title, attachment_filename, created_at }) => ({ id, title, attachment_filename, created_at })),
    assignedAssets: m.membership_status !== "accepted" ? [] : (byMember.get(m.beneficiary_id) ?? []).flatMap(a => {
      const released = a.expires_at !== null && Date.parse(a.expires_at) > Date.now();
      const field = (key: "description" | "masked_reference" | "institution_name", locked: string) =>
        !released ? locked : a.metadata_encrypted ? decryptMetadata(a.estate_id, a.asset_id, key, a[key]!) : a[key];
      try {
        return [{ id: a.asset_id, name: a.name, category: a.category, access_conditions: a.access_conditions,
          permission_level: a.permission_level, is_released: released, grant_expires_at: a.expires_at,
          description: field("description", "Protected until verification completes"),
          institution_name: field("institution_name", "Locked until release"), masked_reference: field("masked_reference", "Locked"),
          files: released ? (byAsset.get(m.beneficiary_id + ":" + a.asset_id) ?? []).map(f => ({
            id: f.id, sanitized_filename: f.sanitized_filename, mime_type: f.mime_type,
            file_size_bytes: f.file_size_bytes, preview_safe: Boolean(f.preview_safe),
          })) : [],
        }];
      } catch { partial = true; return []; }
    }),
  }));
  return jsonOk({ estates, partial });
}
