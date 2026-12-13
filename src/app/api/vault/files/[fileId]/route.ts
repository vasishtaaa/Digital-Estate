import { NextRequest, NextResponse } from "next/server";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  requireApiAuth,
  verifyCsrfOrigin,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { verifyDownloadToken } from "@/lib/security/crypto";
import { requireEstateOwner } from "@/lib/services/access-control";
import { decryptAuthorizedAssetFile } from "@/lib/services/vault";
import { deleteEncryptedBlob } from "@/lib/storage/private-storage";
import { recordAuditEvent } from "@/lib/services/audit";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  const limited = enforceRateLimit(req, "vault:file-get", 60, 60_000);
  if (limited) return limited;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { fileId } = await context.params;
  const mode =
    req.nextUrl.searchParams.get("mode") === "preview" ? "preview" : "download";

  const signedToken = req.nextUrl.searchParams.get("dl");
  if (signedToken) {
    const verified = verifyDownloadToken(signedToken, {
      rt: "vault_file",
      rid: fileId,
      uid: auth.user.id,
      mode,
    });
    if (!verified) {
      return jsonError("Download link is invalid or has expired.", 403);
    }
  }

  try {
    const { file, plaintext } = await decryptAuthorizedAssetFile({
      fileId,
      user: auth.user,
      mode,
    });

    const disposition =
      mode === "preview"
        ? `inline; filename="${file.sanitized_filename}"`
        : `attachment; filename="${file.sanitized_filename}"`;

    return new NextResponse(new Uint8Array(plaintext), {
      status: 200,
      headers: {
        "Content-Type": file.mime_type,
        "Content-Disposition": disposition,
        "Content-Length": String(plaintext.length),
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none';",
      },
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Access denied.",
      mapServiceErrorToStatus(err)
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  const csrfBlocked = verifyCsrfOrigin(req);
  if (csrfBlocked) return csrfBlocked;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { fileId } = await context.params;
  const repo = getDbRepo();
  const file = await repo.getAssetFileById(fileId);
  if (!file) return jsonError("File not found.", 404);

  try {
    const estate = await requireEstateOwner(file.estate_id, auth.user);
    await deleteEncryptedBlob(file.storage_bucket, file.storage_path);
    await repo.deleteAssetFile(file.id);
    await repo.updateEstate(estate.id, {
      storage_used_bytes: Math.max(0, estate.storage_used_bytes - file.file_size_bytes),
    });
    await recordAuditEvent({
      estateId: estate.id,
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: "owner",
      action: "asset_file.delete",
      resourceType: "asset_file",
      resourceId: file.id,
      status: "success",
    });
    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to delete file.",
      mapServiceErrorToStatus(err)
    );
  }
}
