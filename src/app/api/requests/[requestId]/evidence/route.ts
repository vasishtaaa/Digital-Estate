import { NextRequest } from "next/server";
import { z } from "zod";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  requireApiAuth,
  verifyCsrfOrigin,
} from "@/lib/api/http";
import { MAX_UPLOAD_SIZE_BYTES } from "@/lib/security/file-validation";
import { uploadVerificationEvidence } from "@/lib/services/verification";

const evidenceMetaSchema = z.object({
  documentType: z
    .enum(["death_certificate", "medical_record", "legal_affidavit", "other"])
    .default("other"),
  description: z.string().trim().max(500).default(""),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ requestId: string }> }
) {
  const csrfBlocked = verifyCsrfOrigin(req);
  if (csrfBlocked) return csrfBlocked;

  const limited = enforceRateLimit(req, "evidence:upload", 15, 60_000);
  if (limited) return limited;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { requestId } = await context.params;
  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");

  if (!(file instanceof File)) {
    return jsonError("Supporting evidence file is required.", 400);
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return jsonError("File exceeds the 20 MB maximum size limit.", 400);
  }

  const meta = evidenceMetaSchema.safeParse({
    documentType: formData?.get("documentType") || "other",
    description: String(formData?.get("description") || ""),
  });
  if (!meta.success) {
    return jsonError(meta.error.issues[0]?.message || "Invalid evidence metadata.", 400);
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const evidence = await uploadVerificationEvidence({
      user: auth.user,
      requestId,
      documentType: meta.data.documentType,
      description: meta.data.description,
      originalFilename: file.name,
      mimeType: file.type,
      plaintextBuffer: buffer,
    });
    return jsonOk({ evidence }, 201);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to upload evidence.",
      mapServiceErrorToStatus(err)
    );
  }
}
