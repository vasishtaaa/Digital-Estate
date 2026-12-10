import { phoneSchema } from "@/lib/validation/schemas";
import { NextRequest } from "next/server";
import { z } from "zod";
import {
  jsonError,
  jsonOk,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { localRepo } from "@/lib/db/repository-local";
import { isSupabaseConfigured } from "@/lib/config";
import { recordAuditEvent } from "@/lib/services/audit";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  preferredName: z.string().trim().max(80).nullable().optional(),
  phone: phoneSchema.nullable().optional(),
});

export async function GET() {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const sessions = isSupabaseConfigured()
    ? []
    : await localRepo.listLocalSessionsByUser(auth.user.id);

  return jsonOk({
    user: {
      id: auth.user.id,
      email: auth.user.email,
      full_name: auth.user.full_name,
      preferred_name: auth.user.preferred_name,
      phone: auth.user.phone,
      platform_role: auth.user.platform_role,
      account_status: auth.user.account_status,
      email_verified: auth.user.email_verified,
      mfa_enabled: auth.user.mfa_enabled,
      is_demo_account: auth.user.is_demo_account,
    },
    currentSessionId: auth.sessionId,
    sessions: sessions.map((s) => ({
      id: s.id,
      userAgent: s.user_agent,
      ipAddress: s.ip_address,
      createdAt: s.created_at,
      expiresAt: s.expires_at,
      isCurrent: s.id === auth.sessionId,
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, updateProfileSchema);
  if (!parsed.ok) return parsed.response;

  const updated = await getDbRepo().updateProfile(auth.user.id, {
    full_name: parsed.data.fullName,
    preferred_name: parsed.data.preferredName,
    phone: parsed.data.phone,
  });

  await recordAuditEvent({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.platform_role,
    action: "profile.update",
    resourceType: "profile",
    resourceId: auth.user.id,
    status: "success",
  });

  if (!updated) return jsonError("Profile update failed.", 500);
  return jsonOk({ user: { id: updated.id, full_name: updated.full_name,
    preferred_name: updated.preferred_name, phone: updated.phone } });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  if (isSupabaseConfigured()) {
    return jsonError("Manage external sessions from Supabase Auth.", 400);
  }
  const sessionId = req.nextUrl.searchParams.get("sessionId");
  if (sessionId) {
    const target = await localRepo.getLocalSessionById(sessionId);
    if (!target || target.user_id !== auth.user.id) {
      return jsonError("Session not found.", 404);
    }
    await localRepo.revokeLocalSession(sessionId);
  } else {
    await localRepo.revokeAllLocalSessionsForUser(auth.user.id);
  }
  return jsonOk({ ok: true });
}
