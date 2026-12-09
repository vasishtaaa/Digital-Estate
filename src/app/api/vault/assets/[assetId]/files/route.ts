import { parseUuidParam } from "@/lib/api/http";
import { readUploadForm } from "@/lib/api/upload";
import { NextRequest } from "next/server";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  toErrorResponse,
  requireApiAuth,
} from "@/lib/api/http";
import { uploadEncryptedAssetFile } from "@/lib/services/vault";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) {
  const limited = await enforceRateLimit(req, "vault:upload", 20, 60_000);
  if (limited) return limited;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { assetId } = await context.params;
  const invalidId = parseUuidParam(assetId);
  if (invalidId) return invalidId;
  const formData = await readUploadForm(req);
  if (formData instanceof Response) return formData;
  const file = formData?.get("file");

  if (!(file instanceof File)) {
    return jsonError("Attach a valid document file using field 'file'.", 400);
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await uploadEncryptedAssetFile({
      user: auth.user,
      assetId,
      originalFilename: file.name,
      mimeType: file.type,
      plaintextBuffer: buffer,
    });
    return jsonOk({ file: saved }, 201);
  } catch (err) {
    return toErrorResponse(err);
  }
}
