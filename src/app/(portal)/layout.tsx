import React from "react";
import { redirect } from "next/navigation";
import { isDemoModeEnabled } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import { getCurrentSession } from "@/lib/services/auth";
import { DashboardShell } from "@/components/layout/dashboard-shell";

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

  const notifications = await getDbRepo().listNotificationsByUser(session.user.id);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <DashboardShell
      user={{
        id: session.user.id,
        email: session.user.email,
        full_name: session.user.full_name,
        platform_role: session.user.platform_role,
        is_demo_account: session.user.is_demo_account,
      }}
      unreadCount={unreadCount}
      demoEnabled={isDemoModeEnabled()}
    >
      {children}
    </DashboardShell>
  );
}
