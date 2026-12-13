import { NextRequest } from "next/server";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  parseBodyWithSchema,
} from "@/lib/api/http";
import { loginSchema } from "@/lib/validation/schemas";
import { loginWithPassword } from "@/lib/services/auth";

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, "auth:login", 15, 60_000);
  if (limited) return limited;

  const parsed = await parseBodyWithSchema(req, loginSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await loginWithPassword(parsed.data, "admin");
    if (result.status === "hosted_demo") return jsonError("Invalid administrator credentials.", 401);
    if (result.status === "mfa_required") {
      return jsonOk({ mfaRequired: true }, 200);
    }
    return jsonOk({
      mfaRequired: false,
      user: {
        id: result.user.id,
        email: result.user.email,
        full_name: result.user.full_name,
        platform_role: result.user.platform_role,
      },
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Authentication failed.",
      mapServiceErrorToStatus(err) === 429 ? 429 : 401
    );
  }
}
