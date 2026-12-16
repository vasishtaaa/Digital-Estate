import { jsonError, jsonOk, toErrorResponse, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import { getAppUrl } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { upsertOwnerEmergencyCard } from "@/lib/services/emergency-card";
import { updateEmergencyCardSchema } from "@/lib/validation/schemas";

const cardPayloadSchema = updateEmergencyCardSchema.extend({
  rotateToken: z.boolean().optional(),
});

export const GET = withRateLimit("default.read", async (auth, req: NextRequest) => {
  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate && !estateId) return jsonOk({ estate: null, card: null, qrDataUrl: null, publicUrl: null });
  if (!estate) return jsonError("Forbidden.", 403);

  const repo = getDbRepo();
  const card = await repo.getEmergencyCardByEstate(estate.id);
  const publicAccessLog = (await repo.listAuditLogs({
    estateId: estate.id,
    limit: 100,
  }))
    .filter((entry) => entry.action === "emergency_card.public_access")
    .slice(0, 10)
    .map((entry) => {
      const fieldsShown = entry.metadata_json.fieldsShown;
      return {
        created_at: entry.created_at,
        fields_shown: Array.isArray(fieldsShown)
          ? fieldsShown.filter((field): field is string => typeof field === "string")
          : [],
      };
    });
  if (!card) {
    return jsonOk({
      estate,
      card: null,
      qrDataUrl: null,
      publicUrl: null,
      publicAccessLog,
    });
  }

  const publicUrl = `${getAppUrl()}/emergency-card/${card.public_token}`;
  const qrDataUrl = await QRCode.toDataURL(publicUrl, {
    width: 280,
    margin: 2,
    color: { dark: "#0B0B0C", light: "#FFFFFF" },
  });

  return jsonOk({ estate, card, qrDataUrl, publicUrl, publicAccessLog });
});

export const PUT = withRateLimit("default.write", async (auth, req: NextRequest) => {
  const raw = await req.json().catch(() => null);
  const parsed = cardPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message || "Validation failed.", 400);
  }

  try {
    const res = await upsertOwnerEmergencyCard(auth.user, parsed.data);
    return jsonOk(res);
  } catch (err) {
    return toErrorResponse(err);
  }
});
