import { enforceRateLimit, jsonError, jsonOk, parseUuidParam, toErrorResponse, withRateLimit } from "@/lib/api/http";
import { readUploadForm } from "@/lib/api/upload";
import { NextRequest } from "next/server";
import { uploadEncryptedAssetFile } from "@/lib/services/vault";

export const POST = withRateLimit("upload", async (
  auth,
  req: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) => {
  const limited = await enforceRateLimit(req, "vault:upload", 20, 60_000);
  if (limited) return limited;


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
});
