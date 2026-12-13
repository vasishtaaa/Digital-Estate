import { NextRequest, NextResponse } from "next/server";
import {
  enforceRateLimit,
  jsonError,
  mapServiceErrorToStatus,
  requireApiAuth,
} from "@/lib/api/http";
import { verifyDownloadToken } from "@/lib/security/crypto";
import { sanitizeFilename } from "@/lib/security/file-validation";
import { decryptAuthorizedEvidence } from "@/lib/services/verification";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ evidenceId: string }> }
) {
  const limited = enforceRateLimit(req, "evidence:get", 40, 60_000);
  if (limited) return limited;

  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { evidenceId } = await context.params;
  const signedToken = req.nextUrl.searchParams.get("dl");
  if (signedToken) {
    const verified = verifyDownloadToken(signedToken, {
      rt: "evidence",
      rid: evidenceId,
      uid: auth.user.id,
      mode: "download",
    });
    if (!verified) {
      return jsonError("Evidence download link is invalid or has expired.", 403);
    }
  }

  try {
    const { evidence, plaintext } = await decryptAuthorizedEvidence({
      evidenceId,
      user: auth.user,
    });
    const safeFilename = sanitizeFilename(evidence.original_filename);
    return new NextResponse(new Uint8Array(plaintext), {
      status: 200,
      headers: {
        "Content-Type": evidence.mime_type,
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Content-Length": String(plaintext.length),
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none';",
      },
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Forbidden.",
      mapServiceErrorToStatus(err)
    );
  }
}
