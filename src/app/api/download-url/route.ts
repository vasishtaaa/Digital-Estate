import { NextRequest } from "next/server";
import { z } from "zod";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import {
  DEFAULT_SIGNED_URL_TTL_SECONDS,
  signDownloadToken,
} from "@/lib/security/crypto";
import {
  authorizeAssetFileAccess,
  getAcceptedBeneficiaryForEstate,
  getAcceptedVerifierForEstate,
} from "@/lib/services/access-control";

const signedUrlSchema = z.object({
  resourceType: z.enum(["vault_file", "evidence", "legacy_attachment"]),
  resourceId: z.string().min(1),
  mode: z.enum(["preview", "download"]).default("download"),
});

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, "download-url:issue", 40, 60_000);
  if (limited) return limited;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, signedUrlSchema);
  if (!parsed.ok) return parsed.response;

  const { resourceType, resourceId, mode } = parsed.data;
  const repo = getDbRepo();

  if (resourceType === "vault_file") {
    const authz = await authorizeAssetFileAccess({
      fileId: resourceId,
      user: auth.user,
      mode,
    });
    if (!authz.allowed) {
      return jsonError(authz.reason ?? "Unauthorized.", 403);
    }
    const token = signDownloadToken({
      rt: "vault_file",
      rid: resourceId,
      uid: auth.user.id,
      mode,
    });
    return jsonOk({
      url: `/api/vault/files/${encodeURIComponent(resourceId)}?mode=${mode}&dl=${encodeURIComponent(token)}`,
      ttlSeconds: DEFAULT_SIGNED_URL_TTL_SECONDS,
      expiresAt: new Date(
        Date.now() + DEFAULT_SIGNED_URL_TTL_SECONDS * 1000
      ).toISOString(),
    });
  }

  if (resourceType === "evidence") {
    const ev = await repo.getVerificationEvidenceById(resourceId);
    if (!ev) return jsonError("Evidence record not found.", 404);
    const estate = await repo.getEstateById(ev.estate_id);
    if (!estate) return jsonError("Estate not found.", 404);

    const isOwner = estate.owner_id === auth.user.id;
    const isUploader = ev.uploaded_by === auth.user.id;
    const isVerifier = Boolean(
      await getAcceptedVerifierForEstate(ev.estate_id, auth.user)
    );
    if (!isOwner && !isUploader && !isVerifier) {
      return jsonError("Unauthorized.", 403);
    }

    const token = signDownloadToken({
      rt: "evidence",
      rid: resourceId,
      uid: auth.user.id,
      mode: "download",
    });
    return jsonOk({
      url: `/api/evidence/${encodeURIComponent(resourceId)}?dl=${encodeURIComponent(token)}`,
      ttlSeconds: DEFAULT_SIGNED_URL_TTL_SECONDS,
      expiresAt: new Date(
        Date.now() + DEFAULT_SIGNED_URL_TTL_SECONDS * 1000
      ).toISOString(),
    });
  }

  const msg = await repo.getLegacyMessageById(resourceId);
  if (!msg) return jsonError("Legacy message not found.", 404);
  if (msg.owner_id !== auth.user.id) {
    const ben = await getAcceptedBeneficiaryForEstate(msg.estate_id, auth.user);
    if (!ben || ben.id !== msg.beneficiary_id || msg.status !== "released") {
      return jsonError("Unauthorized.", 403);
    }
  }

  const token = signDownloadToken({
    rt: "legacy_attachment",
    rid: resourceId,
    uid: auth.user.id,
    mode: "download",
  });
  return jsonOk({
    url: `/api/legacy-messages/${encodeURIComponent(resourceId)}?attachment=1&dl=${encodeURIComponent(token)}`,
    ttlSeconds: DEFAULT_SIGNED_URL_TTL_SECONDS,
    expiresAt: new Date(
      Date.now() + DEFAULT_SIGNED_URL_TTL_SECONDS * 1000
    ).toISOString(),
  });
}
