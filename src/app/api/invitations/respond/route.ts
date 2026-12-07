import { NextRequest } from "next/server";
import { z } from "zod";
import {
  jsonError,
  jsonOk,
  mapServiceErrorToStatus,
  parseBodyWithSchema,
  requireApiAuth,
} from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { respondToInvitation } from "@/lib/services/people";

const respondSchema = z.object({
  invitationId: z.string().optional(),
  token: z.string().optional(),
  decision: z.enum(["accept", "decline"]),
});

export async function GET() {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  if (!auth.user.email_verified) return jsonError("Verify your email address first.", 403);
  const repo = getDbRepo();
  const invitations = await repo.listInvitationsByEmail(auth.user.email);
  const enriched = await Promise.all(
    invitations.map(async (inv) => {
      const estate = await repo.getEstateById(inv.estate_id);
      const owner = estate ? await repo.getProfileById(estate.owner_id) : null;
      return {
        id: inv.id, role_type: inv.role_type, status: inv.status, expires_at: inv.expires_at,
        estateName: estate?.name ?? "Estate",
        ownerName: owner?.full_name ?? "Estate Owner",
      };
    })
  );

  return jsonOk({ invitations: enriched });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, respondSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const invitation = await respondToInvitation({
      user: auth.user,
      invitationId: parsed.data.invitationId,
      rawToken: parsed.data.token,
      decision: parsed.data.decision,
    });
    return jsonOk({ invitation: { id: invitation.id, status: invitation.status } });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to respond to invitation.",
      mapServiceErrorToStatus(err)
    );
  }
}
