import { parseUuidParam } from "@/lib/api/http";
import { downloadDisposition } from "@/lib/api/upload";
import { enforceIdentityLimit } from "@/lib/api/http";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  jsonError,
  jsonOk,
  toErrorResponse,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { requireEstateOwner } from "@/lib/services/access-control";
import {
  decryptLegacyMessageForUser,
  deleteLegacyMessageForOwner,
  downloadLegacyAttachment,
} from "@/lib/services/legacy";

const patchSchema = z.object({
  status: z.enum(["draft", "sealed", "revoked"]),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;
  const throttled = await enforceIdentityLimit("decrypt", auth.user.id, 30, 60000);
  if (throttled) return throttled;

  const { messageId } = await context.params;
  const invalidId = parseUuidParam(messageId);
  if (invalidId) return invalidId;
  const download = req.nextUrl.searchParams.get("attachment") === "1";

  try {
    if (download) {
      const att = await downloadLegacyAttachment(auth.user, messageId);
      return new NextResponse(new Uint8Array(att.buffer), {
        status: 200,
        headers: {
          "Content-Type": att.mimeType,
          "Content-Disposition": downloadDisposition(att.filename),
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "sandbox; default-src 'none';",
        },
      });
    }
    const res = await decryptLegacyMessageForUser(auth.user, messageId);
    return jsonOk({
      id: res.message.id,
      title: res.message.title,
      body: res.plaintextBody,
      status: res.message.status,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { messageId } = await context.params;
  const invalidId = parseUuidParam(messageId);
  if (invalidId) return invalidId;
  const msg = await getDbRepo().getLegacyMessageById(messageId);
  if (!msg) return jsonError("Legacy message not found.", 404);

  try {
    await requireEstateOwner(msg.estate_id, auth.user);
  } catch (err) {
    return toErrorResponse(err);
  }

  const parsed = await parseBodyWithSchema(req, patchSchema);
  if (!parsed.ok) return parsed.response;

  const updated = await getDbRepo().updateLegacyMessageStatus(
    messageId,
    parsed.data.status
  );
  if (!updated) return jsonError("Legacy message not found.", 404);
  return jsonOk({ message: { id: updated.id, status: updated.status } });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { messageId } = await context.params;
  const invalidId = parseUuidParam(messageId);
  if (invalidId) return invalidId;
  try {
    await deleteLegacyMessageForOwner(auth.user, messageId);
    return jsonOk({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
