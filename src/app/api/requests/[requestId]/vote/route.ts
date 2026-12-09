import { parseUuidParam } from "@/lib/api/http";
import { NextRequest } from "next/server";
import {
  jsonOk,
  toErrorResponse,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { submitVerifierDecision } from "@/lib/services/verification";
import { castVoteSchema } from "@/lib/validation/schemas";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ requestId: string }> }
) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const { requestId } = await context.params;
  const invalidId = parseUuidParam(requestId);
  if (invalidId) return invalidId;
  const parsed = await parseBodyWithSchema(req, castVoteSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await submitVerifierDecision({
      verifierUser: auth.user,
      requestId,
      decision: parsed.data.decision,
      comment: parsed.data.comment,
    });
    return jsonOk(result);
  } catch (err) {
    return toErrorResponse(err);
  }
}
