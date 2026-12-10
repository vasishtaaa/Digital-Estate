import { NextRequest } from "next/server";
import {
  jsonOk,
  toErrorResponse,
  requireApiAuth,
} from "@/lib/api/http";
import { getPrimaryEstateForOwner } from "@/lib/services/access-control";
import { buildScopedTrustGraph } from "@/lib/services/trust-graph";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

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
}
