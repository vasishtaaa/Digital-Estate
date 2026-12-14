import { readUploadForm } from "@/lib/api/upload";
import { NextRequest } from "next/server";
import {
  jsonError,
  jsonOk,
  toErrorResponse,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import {
  createEncryptedLegacyMessage,
} from "@/lib/services/legacy";
import { createLegacyMessageSchema } from "@/lib/validation/schemas";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate && !estateId) return jsonOk({ estate: null, messages: [], beneficiaries: [] });
  if (!estate) return jsonError("Forbidden.", 403);

  const repo = getDbRepo();
  const [messages, beneficiaries] = await Promise.all([
    repo.listLegacyMessagesByEstate(estate.id),
    repo.listBeneficiariesByEstate(estate.id),
  ]);

  const benMap = new Map(beneficiaries.map((b) => [b.id, b]));
  return jsonOk({
    estate: { id: estate.id },
    messages: messages.map(m => ({
      id: m.id,
      beneficiary_name: benMap.get(m.beneficiary_id)?.full_name ?? "Beneficiary",
      title: m.title,
      status: m.status,
      attachment_filename: m.attachment_filename,
      created_at: m.created_at,
      updated_at: m.updated_at,
    })),
    beneficiaries: beneficiaries.map(({ id, full_name, relationship, status }) => ({ id, full_name, relationship, status })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const contentType = req.headers.get("content-type") || "";
  let bodyInput: Record<string, unknown> = {};
  let attachment: { filename: string; mimeType: string; buffer: Buffer } | null = null;

  if (contentType.includes("multipart/form-data")) {
    const formData = await readUploadForm(req);
    if (formData instanceof Response) return formData;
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
    return jsonOk({ message: { id: message.id, status: message.status } }, 201);
  } catch (err) {
    return toErrorResponse(err);
  }
}
