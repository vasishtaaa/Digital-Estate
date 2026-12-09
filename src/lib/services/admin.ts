import { Forbidden } from "@/lib/errors";
import { getDbRepo } from "@/lib/db/repository";
import { recordAuditEvent } from "./audit";
import type { Profile } from "@/types/database";

export async function requireAdmin(user: Profile) {
  if (user.platform_role !== "admin") {
    await recordAuditEvent({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.platform_role,
      action: "admin.access_denied",
      resourceType: "admin_panel",
      resourceId: "admin",
      status: "denied",
    });
    throw new Forbidden("Forbidden: System administrator privileges required.");
  }
}

export async function getAdminOverviewData(adminUser: Profile) {
  await requireAdmin(adminUser);
  const repo = getDbRepo();

  const [allProfiles, allEstates, allRequests, allLogs, allReports] = await Promise.all([
    repo.listProfiles(),
    repo.listAllEstates(),
    repo.listAllAccessRequests(),
    repo.listAuditLogs({ limit: 120 }),
    repo.listMisuseReports(),
  ]);

  const demo = adminUser.is_demo_account;
  const profiles = demo ? allProfiles.filter(p => p.is_demo_account) : allProfiles;
  const estates = demo ? allEstates.filter(e => e.is_demo) : allEstates;
  const estateIds = new Set(estates.map(e => e.id));
  const requests = demo ? allRequests.filter(r => estateIds.has(r.estate_id)) : allRequests;
  const auditLogs = demo ? allLogs.filter(l => l.estate_id && estateIds.has(l.estate_id) && profiles.some(p => p.id === l.actor_id)) : allLogs;
  const misuseReports = demo ? [] : allReports;

  const sanitizedUsers = profiles.map((p) => ({
    id: p.id,
    email: p.email,
    full_name: p.full_name,
    platform_role: p.platform_role,
    account_status: p.account_status,
    email_verified: p.email_verified,
    mfa_enabled: p.mfa_enabled,
    is_demo_account: p.is_demo_account,
    failed_login_attempts: p.failed_login_attempts,
    created_at: p.created_at,
  }));

  const stats = {
    totalUsers: profiles.length,
    activeUsers: profiles.filter((p) => p.account_status === "active").length,
    suspendedUsers: profiles.filter((p) => p.account_status === "suspended").length,
    mfaEnabledUsers: profiles.filter((p) => p.mfa_enabled).length,
    totalEstates: estates.length,
    totalEncryptedStorageBytes: estates.reduce(
      (sum, e) => sum + e.storage_used_bytes,
      0
    ),
    pendingAccessRequests: requests.filter((r) =>
      ["submitted", "awaiting_verification", "under_review"].includes(r.status)
    ).length,
    grantedAccessRequests: requests.filter((r) => r.status === "access_granted")
      .length,
    deniedSecurityEvents: auditLogs.filter((l) => l.status === "denied").length,
    openMisuseReports: misuseReports.filter((m) => m.status === "open").length,
  };

  return {
    stats,
    users: sanitizedUsers,
    estates: estates.map((e) => ({
      id: e.id,
      name: e.name,
      owner_id: e.owner_id,
      status: e.status,
      storage_used_bytes: e.storage_used_bytes,
      is_demo: e.is_demo,
      created_at: e.created_at,
    })),
    auditLogs,
    misuseReports,
  };
}
