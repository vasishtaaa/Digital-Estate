import { dashboardPreview } from "@/lib/services/dashboard-preview";
import { jsonError, jsonOk, withRateLimit } from "@/lib/api/http";
import { NextRequest } from "next/server";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { calculateEstateReadiness } from "@/lib/services/readiness";
import { ASSET_CATEGORY_LABELS } from "@/types/database";

function overviewResponse(data: unknown) {
  const response = jsonOk(data);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const GET = withRateLimit("default.read", async (auth, req: NextRequest) => {
  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

  if (!estate && !estateId) return overviewResponse({ estate: null });
  if (!estate) return jsonError("Forbidden.", 403);

  const repo = getDbRepo();
  const [
    assets,
    files,
    beneficiaries,
    verifiers,
    permissions,
    checkinSettings,
    requests,
    emergencyCard,
    auditLogs,
  ] = await Promise.all([
    repo.listAssetsByEstate(estate.id),
    repo.listAssetFilesByEstate(estate.id),
    repo.listBeneficiariesByEstate(estate.id),
    repo.listVerifiersByEstate(estate.id),
    repo.listAssetPermissionsByEstate(estate.id),
    repo.getCheckinSettingsByEstate(estate.id),
    repo.listAccessRequestsByEstate(estate.id),
    repo.getEmergencyCardByEstate(estate.id),
    repo.listAuditLogs({ estateId: estate.id, limit: 12 }),
  ]);

  const readiness = calculateEstateReadiness({
    owner: auth.user,
    assets,
    beneficiaries,
    permissions,
    verifiers,
    checkinSettings,
    emergencyCard,
  });

  const categoryCounts = new Map<string, number>();
  for (const asset of assets) {
    const label = ASSET_CATEGORY_LABELS[asset.category];
    categoryCounts.set(label, (categoryCounts.get(label) ?? 0) + 1);
  }

  const pendingActions: Array<{
    id: string;
    title: string;
    severity: "info" | "warning" | "critical";
    href: string;
  }> = [];

  if (!auth.user.mfa_enabled) {
    pendingActions.push({
      id: "mfa",
      title: "Enable TOTP multi-factor authentication",
      severity: "warning",
      href: "/dashboard/settings",
    });
  }
  if (requests.some((r) => ["submitted", "awaiting_verification", "under_review", "approved"].includes(r.status))) {
    pendingActions.push({
      id: "active-request",
      title: "Active emergency access request requires review",
      severity: "critical",
      href: "/dashboard/requests",
    });
  }
  if (checkinSettings?.status === "overdue" || checkinSettings?.status === "verification_triggered") {
    pendingActions.push({
      id: "overdue-checkin",
      title: "Safety check-in overdue — confirm availability",
      severity: "critical",
      href: "/dashboard/checkins",
    });
  }
  if (verifiers.filter((v) => v.status === "accepted").length < (checkinSettings?.required_verifier_approvals ?? 2)) {
    pendingActions.push({
      id: "verifiers",
      title: "Complete trusted verifier quorum appointments",
      severity: "info",
      href: "/dashboard/verifiers",
    });
  }
  return overviewResponse({
    user: {
      id: auth.user.id,
      full_name: auth.user.full_name,
      preferred_name: auth.user.preferred_name,
      email: auth.user.email,
      platform_role: auth.user.platform_role,
      mfa_enabled: auth.user.mfa_enabled,
      email_verified: auth.user.email_verified,
      is_demo_account: auth.user.is_demo_account,
    },
    estate,
    preview: dashboardPreview(assets, beneficiaries, permissions),
    metrics: {
      totalAssets: assets.length,
      totalEncryptedFiles: files.length,
      totalBeneficiaries: beneficiaries.filter((b) => b.status === "accepted" || b.status === "invited").length,
      acceptedBeneficiaries: beneficiaries.filter((b) => b.status === "accepted").length,
      totalVerifiers: verifiers.filter((v) => v.status !== "revoked").length,
      acceptedVerifiers: verifiers.filter((v) => v.status === "accepted").length,
    },
    readiness,
    checkinSettings,
    releaseWaitingUntil: requests
      .flatMap((request) => request.status === "approved" && request.waiting_period_ends_at ? [request.waiting_period_ends_at] : [])
      .sort((first, second) => Date.parse(first) - Date.parse(second))[0] ?? null,
    categoryDistribution: Array.from(categoryCounts.entries()).map(([name, count]) => ({
      name,
      count,
    })),
    pendingActions,
    recentActivity: auditLogs,
  });
});
