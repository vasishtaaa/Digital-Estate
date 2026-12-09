import { parseUuidParam } from "@/lib/api/http";
import { downloadDisposition } from "@/lib/api/upload";
import { enforceIdentityLimit } from "@/lib/api/http";
import { NextRequest, NextResponse } from "next/server";
import {
  toErrorResponse,
  requireApiAuth,
} from "@/lib/api/http";
import { decryptAuthorizedEvidence } from "@/lib/services/verification";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ evidenceId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;
  const throttled = await enforceIdentityLimit("decrypt", auth.user.id, 30, 60000);
  if (throttled) return throttled;

  const { evidenceId } = await context.params;
  const invalidId = parseUuidParam(evidenceId);
  if (invalidId) return invalidId;
  try {
    const { evidence, plaintext } = await decryptAuthorizedEvidence({
      evidenceId,
      user: auth.user,
    });
    return new NextResponse(new Uint8Array(plaintext), {
      status: 200,
      headers: {
        "Content-Type": evidence.mime_type,
        "Content-Disposition": downloadDisposition(evidence.original_filename),
        "Content-Length": String(plaintext.length),
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none';",
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
