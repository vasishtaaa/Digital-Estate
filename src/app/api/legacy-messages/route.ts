import { NextRequest } from "next/server";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  requireApiAuth,
  verifyCsrfOrigin,
} from "@/lib/api/http";
import { MAX_UPLOAD_SIZE_BYTES } from "@/lib/security/file-validation";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import {
  createEncryptedLegacyMessage,
  decryptLegacyMessageForUser,
} from "@/lib/services/legacy";
import { createLegacyMessageSchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate) return jsonError("Forbidden.", 403);

  const repo = getDbRepo();
  const [messages, beneficiaries] = await Promise.all([
    repo.listLegacyMessagesByEstate(estate.id),
    repo.listBeneficiariesByEstate(estate.id),
  ]);

  const benMap = new Map(beneficiaries.map((b) => [b.id, b]));
  const decrypted = await Promise.all(
    messages.map(async (m) => {
      const { plaintextBody } = await decryptLegacyMessageForUser(auth.user, m.id);
      return {
        id: m.id,
        estate_id: m.estate_id,
        beneficiary_id: m.beneficiary_id,
        beneficiary_name: benMap.get(m.beneficiary_id)?.full_name ?? "Beneficiary",
        title: m.title,
        body: plaintextBody,
        release_condition: m.release_condition,
        status: m.status,
        attachment_filename: m.attachment_filename,
        attachment_size_bytes: m.attachment_size_bytes,
        created_at: m.created_at,
        updated_at: m.updated_at,
      };
    })
  );

  return jsonOk({ estate, messages: decrypted, beneficiaries });
}

export async function POST(req: NextRequest) {
  const csrfBlocked = verifyCsrfOrigin(req);
  if (csrfBlocked) return csrfBlocked;

  const limited = enforceRateLimit(req, "legacy:create", 20, 60_000);
  if (limited) return limited;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const contentType = req.headers.get("content-type") || "";
  let bodyInput: Record<string, unknown> = {};
  let attachment: { filename: string; mimeType: string; buffer: Buffer } | null = null;

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    bodyInput = {
      estateId: String(formData.get("estateId") || ""),
      beneficiaryId: String(formData.get("beneficiaryId") || ""),
      title: String(formData.get("title") || ""),
      body: String(formData.get("body") || ""),
      releaseCondition: String(formData.get("releaseCondition") || "upon_emergency_grant"),
      status: String(formData.get("status") || "sealed"),
    };
    const file = formData.get("attachment");
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_UPLOAD_SIZE_BYTES) {
        return jsonError("Attachment exceeds the 20 MB maximum size limit.", 400);
      }
      attachment = {
        filename: file.name,
        mimeType: file.type,
        buffer: Buffer.from(await file.arrayBuffer()),
      };
    }
  } else {
    bodyInput = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  }

  const parsed = createLegacyMessageSchema.safeParse(bodyInput);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Validation failed.", 400);
  }

  try {
    const message = await createEncryptedLegacyMessage(auth.user, {
      ...parsed.data,
      attachment,
    });
    return jsonOk({ message }, 201);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to save legacy message.",
      mapServiceErrorToStatus(err)
    );
  }
}
