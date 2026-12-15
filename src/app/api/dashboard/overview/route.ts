import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireApiAuth } from "@/lib/api/http";
import { getDbRepo } from "@/lib/db/repository";
import { getPrimaryEstateForOwner, requireEstateOwner } from "@/lib/services/access-control";
import { calculateEstateReadiness } from "@/lib/services/readiness";
import { buildScopedTrustGraph } from "@/lib/services/trust-graph";
import { ASSET_CATEGORY_LABELS } from "@/types/database";

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  const estateId = req.nextUrl.searchParams.get("estateId");
  const estate = estateId
    ? await requireEstateOwner(estateId, auth.user).catch(() => null)
    : await getPrimaryEstateForOwner(auth.user.id);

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
    notifications,
    auditLogs,
    trustGraph,
    annualReviewRecord,
  ] = await Promise.all([
    repo.listAssetsByEstate(estate.id),
    repo.listAssetFilesByEstate(estate.id),
    repo.listBeneficiariesByEstate(estate.id),
    repo.listVerifiersByEstate(estate.id),
    repo.listAssetPermissionsByEstate(estate.id),
    repo.getCheckinSettingsByEstate(estate.id),
    repo.listAccessRequestsByEstate(estate.id),
    repo.getEmergencyCardByEstate(estate.id),
    repo.listNotificationsByUser(auth.user.id),
    repo.listAuditLogs({ estateId: estate.id, limit: 12 }),
    buildScopedTrustGraph(estate.id, auth.user),
    repo.getEstateFeatureRecord(estate.id, "annual_review", "annual"),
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
  const reviewedAt =
    typeof annualReviewRecord?.payload.lastReviewedAt === "string"
      ? Date.parse(annualReviewRecord.payload.lastReviewedAt)
      : Date.parse(estate.created_at);
  if (!Number.isFinite(reviewedAt) || Date.now() - reviewedAt >= 365 * 86_400_000) {
    pendingActions.push({
      id: "annual-review",
      title: "Annual plan health review is due",
      severity: "warning",
      href: "/dashboard/annual-review",
    });
  }

  return jsonOk({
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
    metrics: {
      totalAssets: assets.length,
      totalEncryptedFiles: files.length,
      totalBeneficiaries: beneficiaries.filter((b) => b.status !== "revoked").length,
      acceptedBeneficiaries: beneficiaries.filter((b) => b.status === "accepted").length,
      totalVerifiers: verifiers.filter((v) => v.status !== "revoked").length,
      acceptedVerifiers: verifiers.filter((v) => v.status === "accepted").length,
      unreadNotifications: notifications.filter((n) => !n.is_read).length,
    },
    readiness,
    checkinSettings,
    categoryDistribution: Array.from(categoryCounts.entries()).map(([name, count]) => ({
      name,
      count,
    })),
    pendingActions,
    recentActivity: auditLogs,
    trustGraph,
  });
}
