import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  parseBodyWithSchema,
  requireApiAuth,
  verifyCsrfOrigin,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { verifyDownloadToken } from "@/lib/security/crypto";
import { sanitizeFilename } from "@/lib/security/file-validation";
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
  const limited = enforceRateLimit(req, "legacy:get", 40, 60_000);
  if (limited) return limited;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { messageId } = await context.params;
  const download = req.nextUrl.searchParams.get("attachment") === "1";

  const signedToken = req.nextUrl.searchParams.get("dl");
  if (download && signedToken) {
    const verified = verifyDownloadToken(signedToken, {
      rt: "legacy_attachment",
      rid: messageId,
      uid: auth.user.id,
      mode: "download",
    });
    if (!verified) {
      return jsonError("Attachment download link is invalid or has expired.", 403);
    }
  }

  try {
    if (download) {
      const att = await downloadLegacyAttachment(auth.user, messageId);
      const safeName = sanitizeFilename(att.filename);
      return new NextResponse(new Uint8Array(att.buffer), {
        status: 200,
        headers: {
          "Content-Type": att.mimeType,
          "Content-Disposition": `attachment; filename="${safeName}"`,
          "Cache-Control": "no-store, private",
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
    return jsonError(
      err instanceof Error ? err.message : "Forbidden.",
      mapServiceErrorToStatus(err)
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { messageId } = await context.params;
  const msg = await getDbRepo().getLegacyMessageById(messageId);
  if (!msg) return jsonError("Legacy message not found.", 404);

  try {
    await requireEstateOwner(msg.estate_id, auth.user);
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Forbidden.",
      mapServiceErrorToStatus(err)
    );
  }

  const parsed = await parseBodyWithSchema(req, patchSchema);
  if (!parsed.ok) return parsed.response;

  const updated = await getDbRepo().updateLegacyMessageStatus(
    messageId,
    parsed.data.status
  );
  return jsonOk({ message: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  const csrfBlocked = verifyCsrfOrigin(req);
  if (csrfBlocked) return csrfBlocked;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { messageId } = await context.params;
  try {
    await deleteLegacyMessageForOwner(auth.user, messageId);
    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Delete failed.",
      mapServiceErrorToStatus(err)
    );
  }
}
