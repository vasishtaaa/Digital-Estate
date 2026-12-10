import { parseUuidParam } from "@/lib/api/http";
import { summarizeEvidence } from "@/lib/api/request-summary";
import { readUploadForm } from "@/lib/api/upload";
import { enforceIdentityLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  toErrorResponse,
  requireApiAuth,
} from "@/lib/api/http";
import { uploadVerificationEvidence } from "@/lib/services/verification";
import type { EvidenceDocumentType } from "@/types/database";

const VALID_DOC_TYPES = new Set<EvidenceDocumentType>([
  "death_certificate",
  "medical_record",
  "legal_affidavit",
  "other",
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ requestId: string }> }
) {
  const limited = await enforceRateLimit(req, "evidence:upload", 15, 60_000);
  if (limited) return limited;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { requestId } = await context.params;
  const invalidId = parseUuidParam(requestId);
  if (invalidId) return invalidId;
  const throttled = await enforceIdentityLimit("evidence", requestId + ":" + auth.user.id, 10, 3600000);
  if (throttled) return throttled;
  const formData = await readUploadForm(req);
  if (formData instanceof Response) return formData;
  const file = formData?.get("file");
  const rawType = String(formData?.get("documentType") || "other");
  const description = String(formData?.get("description") || "");
  if (description.length > 500) return jsonError("Evidence description exceeds 500 characters.", 400);

  if (!(file instanceof File)) {
    return jsonError("Supporting evidence file is required.", 400);
  }

  const documentType: EvidenceDocumentType = VALID_DOC_TYPES.has(
    rawType as EvidenceDocumentType
  )
    ? (rawType as EvidenceDocumentType)
    : "other";

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const evidence = await uploadVerificationEvidence({
      user: auth.user,
      requestId,
      documentType,
      description,
      originalFilename: file.name,
      mimeType: file.type,
      plaintextBuffer: buffer,
    });
    return jsonOk({ evidence: summarizeEvidence(evidence) }, 201);
  } catch (err) {
    return toErrorResponse(err);
  }
}
