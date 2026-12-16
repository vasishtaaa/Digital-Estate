import { enforceIdentityLimit, jsonOk, parseBodyWithSchema, toErrorResponse, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { registerSchema } from "@/lib/validation/schemas";
import { createDirectSessionForUser, registerUser } from "@/lib/services/auth";
import { isSupabaseConfigured } from "@/lib/config";

export const POST = withRateLimit("auth.register", async (_session, req: NextRequest) => {
  const parsed = await parseBodyWithSchema(req, registerSchema);
  if (!parsed.ok) return parsed.response;
  const throttled = await enforceIdentityLimit("registration", parsed.data.email, 5, 3600000);
  if (throttled) return throttled;

  try {
    const res = await registerUser(parsed.data);
    if (!isSupabaseConfigured()) {
      await createDirectSessionForUser(res.profile);
    }
    return jsonOk(
      {
        confirmation: res.confirmation,
        user: {
          id: res.profile.id,
          email: res.profile.email,
          full_name: res.profile.full_name,
          email_verified: res.profile.email_verified,
        },
        ...(process.env.NODE_ENV === "development" ? { verificationUrlPreview: res.verificationUrlPreview } : {}),
      },
      201
    );
  } catch (err) {
    return toErrorResponse(err);
  }
});
