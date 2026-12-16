import { jsonError, jsonOk, parseBodyWithSchema, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { z } from "zod";
import { isDemoModeEnabled } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import { recordAuditEvent } from "@/lib/services/audit";
import { createDirectSessionForUser, getCurrentSession } from "@/lib/services/auth";
import { triggerVerificationWorkflowFromMissedCheckin } from "@/lib/services/checkins";
import {
  DEMO_ACCOUNTS,
  ensureDemoEnvironmentSeeded,
  resetAndSeedDemoEnvironment,
} from "@/lib/services/demo";
import {
  authorizeAssetFileAccess,
} from "@/lib/services/access-control";
import { demoSimulateWaitingPeriodRelease } from "@/lib/services/demo-actions";

const demoActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("seed") }),
  z.object({ action: z.literal("reset") }),
  z.object({
    action: z.literal("switch_user"),
    accountKey: z.enum([
      "owner",
      "beneficiary1",
      "beneficiary2",
      "verifier1",
      "verifier2",
      "admin",
    ]),
  }),
  z.object({ action: z.literal("simulate_missed_checkin") }),
  z.object({ action: z.literal("simulate_grace_expired") }),
  z.object({
    action: z.literal("simulate_waiting_period_release"),
    requestId: z.uuid(),
  }),
  z.object({
    action: z.literal("test_unauthorized_access"),
  }),
]);

function assertDemoAllowed() {
  if (!isDemoModeEnabled()) {
    return jsonError(
      "Demonstration mode is strictly disabled in production environments.",
      403
    );
  }
  return null;
}

export const GET = withRateLimit("public.read", async () => {
  const blocked = assertDemoAllowed();
  if (blocked) return blocked;

  const seeded = await ensureDemoEnvironmentSeeded();
  const repo = getDbRepo();
  const [estate, checkin, requests, assets, logs] = await Promise.all([
    repo.getEstateById(seeded.estateId),
    repo.getCheckinSettingsByEstate(seeded.estateId),
    repo.listAccessRequestsByEstate(seeded.estateId),
    repo.listAssetsByEstate(seeded.estateId),
    repo.listAuditLogs({ estateId: seeded.estateId, limit: 30 }),
  ]);

  const current = await getCurrentSession();

  return jsonOk({
    demoEnabled: true,
    estate,
    checkin,
    requests,
    assetCount: assets.length,
    accounts: DEMO_ACCOUNTS,
    currentUserEmail: current?.user.email ?? null,
    recentLogs: logs,
  });
});

export const POST = withRateLimit("public.write", async (_session, req: NextRequest) => {
  const blocked = assertDemoAllowed();
  if (blocked) return blocked;

  const parsed = await parseBodyWithSchema(req, demoActionSchema);
  if (!parsed.ok) return parsed.response;

  const repo = getDbRepo();
  const seeded = await ensureDemoEnvironmentSeeded();
  const current = await getCurrentSession();
  const actor = current?.user ?? seeded.accounts.owner;

  if (parsed.data.action === "seed") {
    return jsonOk({ ok: true, estateId: seeded.estateId });
  }

  if (parsed.data.action === "reset") {
    const reset = await resetAndSeedDemoEnvironment();
    await createDirectSessionForUser(reset.accounts.owner);
    return jsonOk({
      ok: true,
      estateId: reset.estateId,
      switchedTo: reset.accounts.owner.email,
      redirectTo: "/dashboard",
    });
  }

  if (parsed.data.action === "switch_user") {
    const accountKey = parsed.data.accountKey;
    const targetDesc = DEMO_ACCOUNTS.find((a) => a.key === accountKey);
    const targetProfile = seeded.accounts[accountKey];
    if (!targetProfile.is_demo_account) {
      return jsonError("User switching is restricted to isolated demo accounts.", 403);
    }
    await createDirectSessionForUser(targetProfile);
    await recordAuditEvent({
      estateId: seeded.estateId,
      actorId: targetProfile.id,
      actorEmail: targetProfile.email,
      actorRole: targetProfile.platform_role,
      action: "demo.switch_user",
      resourceType: "profile",
      resourceId: targetProfile.id,
      status: "success",
    });
    return jsonOk({
      ok: true,
      user: {
        email: targetProfile.email,
        full_name: targetProfile.full_name,
        roleLabel: targetDesc?.roleLabel,
      },
      redirectTo: targetDesc?.defaultRedirect ?? "/dashboard",
    });
  }

  if (parsed.data.action === "simulate_missed_checkin") {
    const settings = await triggerVerificationWorkflowFromMissedCheckin({
      estateId: seeded.estateId,
      actor,
      stage: "missed",
      isDemoSimulation: true,
    });
    return jsonOk({
      ok: true,
      simulated: true,
      message:
        "Simulated missed check-in. Estate moved to Overdue; NO documents were released.",
      settings,
    });
  }

  if (parsed.data.action === "simulate_grace_expired") {
    const settings = await triggerVerificationWorkflowFromMissedCheckin({
      estateId: seeded.estateId,
      actor,
      stage: "grace_expired",
      isDemoSimulation: true,
    });
    return jsonOk({
      ok: true,
      simulated: true,
      message:
        "Simulated grace period expiration. Estate requires multi-person verification; vault remains encrypted.",
      settings,
    });
  }

  if (parsed.data.action === "simulate_waiting_period_release") {
    const request = await repo.getAccessRequestById(parsed.data.requestId);
    if (request?.estate_id !== seeded.estateId) return jsonError("Demo request not found.", 404);
    if (!current?.user.is_demo_account) return jsonError("Demo sign-in required.", 403);
    const result = await demoSimulateWaitingPeriodRelease(current.user, request.id);
    return jsonOk({
      ok: true,
      simulated: true,
      message: `Simulated waiting-period completion and released ${result.grantedCount} authorized asset(s).`,
      result,
    });
  }

  // Test unauthorized access attempt: Beneficiary 2 (Claire) tries to download Beneficiary 1's (Marcus) Insurance Policy file!
  const files = await repo.listAssetFilesByEstate(seeded.estateId);
  const assets = await repo.listAssetsByEstate(seeded.estateId);
  const insuranceAsset = assets.find((a) => a.category === "insurance_policy");
  const insuranceFile = files.find((f) => f.asset_id === insuranceAsset?.id);

  if (!insuranceFile) {
    return jsonError("Demo insurance asset file not found.", 404);
  }

  const check = await authorizeAssetFileAccess({
    fileId: insuranceFile.id,
    user: seeded.accounts.beneficiary2,
    mode: "download",
  });

  await recordAuditEvent({
    estateId: seeded.estateId,
    actorId: seeded.accounts.beneficiary2.id,
    actorEmail: seeded.accounts.beneficiary2.email,
    actorRole: "beneficiary",
    action: "demo.unauthorized_access_probe",
    resourceType: "asset_file",
    resourceId: insuranceFile.id,
    status: check.allowed ? "error" : "denied",
    metadata: { reason: check.reason },
  });

  return jsonOk({
    blocked: !check.allowed,
    targetAsset: insuranceAsset?.name,
    attemptedBy: seeded.accounts.beneficiary2.full_name,
    serverDecision: check.reason,
  });
});
