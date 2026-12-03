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
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { confirmOwnerCheckin, updateCheckinConfiguration } from "@/lib/services/checkins";
import { updateCheckinSchema } from "@/lib/validation/schemas";

const confirmSchema = z.object({
  estateId: z.string().min(1),
});

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate) return jsonError("Forbidden.", 403);

  const repo = getDbRepo();
  const [settings, history] = await Promise.all([
    repo.getCheckinSettingsByEstate(estate.id),
    repo.listCheckinHistoryByEstate(estate.id),
  ]);

  return jsonOk({ estate, settings, history });
}

export async function PUT(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, updateCheckinSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const settings = await updateCheckinConfiguration(auth.user, parsed.data);
    return jsonOk({ settings });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to update check-in settings.",
      mapServiceErrorToStatus(err)
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const parsed = await parseBodyWithSchema(req, confirmSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const settings = await confirmOwnerCheckin(auth.user, parsed.data.estateId);
    return jsonOk({ settings });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to confirm check-in.",
      mapServiceErrorToStatus(err)
    );
  }
}
