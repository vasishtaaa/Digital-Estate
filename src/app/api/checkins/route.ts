import { jsonError, jsonOk, parseBodyWithSchema, toErrorResponse, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { z } from "zod";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { confirmOwnerCheckin, updateCheckinConfiguration } from "@/lib/services/checkins";
import { updateCheckinSchema } from "@/lib/validation/schemas";

const confirmSchema = z.object({
  estateId: z.uuid(),
});

export const GET = withRateLimit("default.read", async (auth, req: NextRequest) => {
  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate && !estateId) return jsonOk({ estate: null, settings: null, history: [] });
  if (!estate) return jsonError("Forbidden.", 403);

  const repo = getDbRepo();
  const [settings, history] = await Promise.all([
    repo.getCheckinSettingsByEstate(estate.id),
    repo.listCheckinHistoryByEstate(estate.id),
  ]);

  return jsonOk({ estate, settings, history });
});

export const PUT = withRateLimit("default.write", async (auth, req: NextRequest) => {
  const parsed = await parseBodyWithSchema(req, updateCheckinSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const settings = await updateCheckinConfiguration(auth.user, parsed.data);
    return jsonOk({ settings });
  } catch (err) {
    return toErrorResponse(err);
  }
});

export const POST = withRateLimit("default.write", async (auth, req: NextRequest) => {
  const parsed = await parseBodyWithSchema(req, confirmSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const settings = await confirmOwnerCheckin(auth.user, parsed.data.estateId);
    return jsonOk({ settings });
  } catch (err) {
    return toErrorResponse(err);
  }
});
