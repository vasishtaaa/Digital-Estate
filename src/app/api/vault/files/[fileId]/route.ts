import { parseUuidParam } from "@/lib/api/http";
import { downloadDisposition } from "@/lib/api/upload";
import { enforceIdentityLimit } from "@/lib/api/http";
import { NextRequest, NextResponse } from "next/server";
import {
  jsonError,
  jsonOk,
  toErrorResponse,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { requireEstateOwner } from "@/lib/services/access-control";
import { decryptAuthorizedAssetFile } from "@/lib/services/vault";
import { cleanupEncryptedBlob } from "@/lib/storage/private-storage";
import { recordAuditEvent } from "@/lib/services/audit";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;
  const throttled = await enforceIdentityLimit("decrypt", auth.user.id, 30, 60000);
  if (throttled) return throttled;

  const { fileId } = await context.params;
  const invalidId = parseUuidParam(fileId);
  if (invalidId) return invalidId;
  const mode =
    req.nextUrl.searchParams.get("mode") === "preview" ? "preview" : "download";

  try {
    const { file, plaintext } = await decryptAuthorizedAssetFile({
      fileId,
      user: auth.user,
      mode,
    });

    const disposition = downloadDisposition(file.sanitized_filename, mode === "preview");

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
    return toErrorResponse(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { fileId } = await context.params;
  const invalidId = parseUuidParam(fileId);
  if (invalidId) return invalidId;
  const repo = getDbRepo();
  const file = await repo.getAssetFileById(fileId);
  if (!file) return jsonError("File not found.", 404);

  try {
    const estate = await requireEstateOwner(file.estate_id, auth.user);
    await repo.deleteAssetFile(file.id);
    await cleanupEncryptedBlob(file.storage_bucket, file.storage_path);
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
    return toErrorResponse(err);
  }
}
