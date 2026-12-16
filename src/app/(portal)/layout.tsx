import React from "react";
import { redirect } from "next/navigation";
import { isDemoModeEnabled } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import { getCurrentSession } from "@/lib/services/auth";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import type { EstateContext } from "@/components/layout/estate-context";

export const dynamic = "force-dynamic";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const repo = getDbRepo();
  const { user } = session;
  const [notificationResult, beneficiaryResult, verifierResult, unreadResult] = await Promise.allSettled([
    repo.listNotificationsByUser(user.id, 5),
    user.email_verified ? repo.listBeneficiariesByUser(user.id) : [],
    user.email_verified ? repo.listVerifiersByUser(user.id) : [],
    repo.countUnreadNotifications(user.id),
  ]);
  const notifications = notificationResult.status === "fulfilled" ? notificationResult.value : [];
  const unreadCount = unreadResult.status === "fulfilled" ? unreadResult.value : notifications.filter((n) => !n.is_read).length;
  const beneficiaries = beneficiaryResult.status === "fulfilled" ? beneficiaryResult.value : [];
  const verifiers = verifierResult.status === "fulfilled" ? verifierResult.value : [];
  const memberships = [
    ...beneficiaries.filter((item) => item.status === "accepted").map((item) => ({ estateId: item.estate_id, scope: "beneficiary" as const })),
    ...verifiers.filter((item) => item.status === "accepted").map((item) => ({ estateId: item.estate_id, scope: "verifier" as const })),
  ];
  const ownerNames = new Map(await Promise.all([...new Set(memberships.map(({ estateId }) => estateId))].map(async (estateId) => {
    try {
      const estate = await repo.getEstateById(estateId);
      const owner = estate && await repo.getProfileById(estate.owner_id);
      return [estateId, owner?.full_name || estate?.name || "Estate"] as const;
    } catch {
      return [estateId, "Estate"] as const;
    }
  })));
  const estateContexts: EstateContext[] = memberships.map((membership) => ({
    ...membership,
    ownerName: ownerNames.get(membership.estateId) ?? "Estate",
  }));

  return (
    <DashboardShell
      user={{
        full_name: user.full_name,
        platform_role: user.platform_role,
        is_demo_account: user.is_demo_account,
      }}
      estateContexts={estateContexts}
      notices={notifications.slice(0, 5).map((notification) => ({
        title: notification.title,
        isRead: notification.is_read,
        date: notification.created_at,
      }))}
      unreadCount={unreadCount}
      demoEnabled={isDemoModeEnabled()}
    >
      {children}
    </DashboardShell>
  );
}
