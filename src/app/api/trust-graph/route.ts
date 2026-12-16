import { jsonOk, toErrorResponse, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { getPrimaryEstateForOwner } from "@/lib/services/access-control";
import { buildScopedTrustGraph } from "@/lib/services/trust-graph";

export const GET = withRateLimit("default.read", async (auth, req: NextRequest) => {
  const estateId =
    req.nextUrl.searchParams.get("estateId") ||
    (await getPrimaryEstateForOwner(auth.user.id))?.id;
  if (!estateId) return jsonOk({ estate: null, nodes: [], edges: [] });

  try {
    const graph = await buildScopedTrustGraph(estateId, auth.user);
    return jsonOk(graph);
  } catch (err) {
    return toErrorResponse(err);
  }
});
