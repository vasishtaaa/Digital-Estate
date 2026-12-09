import { readUploadForm } from "@/lib/api/upload";
import { NextRequest } from "next/server";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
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
    return jsonError(
      err instanceof Error ? err.message : "Encrypted file upload failed.",
      mapServiceErrorToStatus(err)
    );
  }
}
