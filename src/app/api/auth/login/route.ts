import { NextRequest } from "next/server";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  parseBodyWithSchema,
} from "@/lib/api/http";
import { loginSchema } from "@/lib/validation/schemas";
import { loginWithPassword } from "@/lib/services/auth";

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, "auth:login", 15, 60_000);
  if (limited) return limited;

  const parsed = await parseBodyWithSchema(req, loginSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const result = await loginWithPassword(parsed.data);
    if (result.status === "hosted_demo") return jsonOk({ hostedDemo: true });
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
    if (err instanceof Error && err.message === "Rate limit exceeded.") {
      return jsonError("Too many attempts. Please try again later.", 429);
    }
    return jsonError("Invalid email or password.", 401);
  }
}
