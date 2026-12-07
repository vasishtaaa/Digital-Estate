import { NextRequest } from "next/server";
import {
  enforceRateLimit,
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  parseBodyWithSchema,
} from "@/lib/api/http";
import { registerSchema } from "@/lib/validation/schemas";
import { createDirectSessionForUser, registerUser } from "@/lib/services/auth";
import { isSupabaseConfigured } from "@/lib/config";

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, "auth:register", 10, 60_000);
  if (limited) return limited;

  const parsed = await parseBodyWithSchema(req, registerSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const res = await registerUser(parsed.data);
    if (!isSupabaseConfigured()) {
      await createDirectSessionForUser(res.profile);
    }
    return jsonOk(
      {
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
    return jsonError(
      err instanceof Error ? err.message : "Registration failed.",
      mapServiceErrorToStatus(err)
    );
  }
}
