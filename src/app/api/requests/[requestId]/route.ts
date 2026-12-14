import { jsonOk, parseBodyWithSchema, parseUuidParam, toErrorResponse, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { z } from "zod";
import {
  ownerCancelAccessRequest,
  releaseApprovedAccessRequest,
} from "@/lib/services/verification";

const requestActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cancel"),
    reason: z.string().trim().min(5).max(1000),
  }),
  z.object({
    action: z.literal("release"),
  }),
]);

export const POST = withRateLimit("default.write", async (
  auth,
  req: NextRequest,
  context: { params: Promise<{ requestId: string }> }
) => {
  const { requestId } = await context.params;
  const invalidId = parseUuidParam(requestId);
  if (invalidId) return invalidId;
  const parsed = await parseBodyWithSchema(req, requestActionSchema);
  if (!parsed.ok) return parsed.response;

  try {
    if (parsed.data.action === "cancel") {
      const request = await ownerCancelAccessRequest({
        owner: auth.user,
        requestId,
        reason: parsed.data.reason,
      });
      return jsonOk({ request });
    }

    const result = await releaseApprovedAccessRequest({
      actor: auth.user,
      requestId,
    });
    return jsonOk(result);
  } catch (err) {
    return toErrorResponse(err);
  }
});
