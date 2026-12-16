import { isDemoModeEnabled } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import { getAcceptedVerifierForEstate, ForbiddenError } from "./access-control";
import { ensureDemoEnvironmentSeeded } from "./demo";
import { releaseApprovedAccessRequest } from "./verification";
import type { Profile } from "@/types/database";

export async function demoSimulateWaitingPeriodRelease(actor: Profile, requestId: string) {
  if (!isDemoModeEnabled() || !actor.is_demo_account) throw new ForbiddenError("Forbidden: demo only.");
  const repo = getDbRepo();
  const demo = await ensureDemoEnvironmentSeeded();
  const request = await repo.getAccessRequestById(requestId);
  const estate = await repo.getEstateById(demo.estateId);
  if (!estate?.is_demo || request?.estate_id !== estate.id || request.status !== "approved" ||
      !Object.values(demo.accounts).some((account) => account.id === actor.id) ||
      (actor.id !== estate.owner_id && actor.id !== request.requester_user_id &&
       !await getAcceptedVerifierForEstate(estate.id, actor))) {
    throw new ForbiddenError("Forbidden: authorized demo request required.");
  }
  const updated = await repo.updateAccessRequestIfStatus(requestId, "approved", {
    waiting_period_ends_at: new Date(Date.now() - 1000).toISOString(),
  });
  if (!updated) throw new ForbiddenError("This request is no longer approved.");
  return releaseApprovedAccessRequest({ actor, requestId });
}
