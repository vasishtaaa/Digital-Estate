import { parseUuidParam, toErrorResponse, withRateLimit } from "@/lib/api/http";
import { downloadDisposition } from "@/lib/api/upload";
import { NextRequest, NextResponse } from "next/server";
import { decryptAuthorizedEvidence } from "@/lib/services/verification";

export const GET = withRateLimit("download", async (
  auth,
  _req: NextRequest,
  context: { params: Promise<{ evidenceId: string }> }
) => {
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
});
