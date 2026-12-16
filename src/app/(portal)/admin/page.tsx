"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Shield, Users, Activity, AlertOctagon } from "lucide-react";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { formatBytes, formatDateTime } from "@/lib/utils";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import { localeForLanguage } from "@/i18n/format";

interface AdminOverview {
  stats: {
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    mfaEnabledUsers: number;
    totalEstates: number;
    totalEncryptedStorageBytes: number;
    pendingAccessRequests: number;
    grantedAccessRequests: number;
    deniedSecurityEvents: number;
    openMisuseReports: number;
  };
  users: Array<{
    id: string;
    email: string;
    full_name: string;
    platform_role: string;
    account_status: "active" | "suspended" | "locked";
    email_verified: boolean;
    mfa_enabled: boolean;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: string;
    actor_email: string;
    action: string;
    status: string;
    created_at: string;
  }>;
  misuseReports: Array<{
    id: string;
    category: string;
    details: string;
    status: "open" | "investigating" | "resolved" | "dismissed";
    created_at: string;
  }>;
}

export default function AdminDashboardPage() {
  const { toast } = useToast();
  const { language } = useAccessibility();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/overview")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          setData(await res.json());
          setError(null);
        } else {
          const err = await res.json().catch(() => ({}));
          setError(err.error || "Administrator access required.");
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not load administrator data. Check your connection and try again.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const setAccountStatus = async (
    userId: string,
    accountStatus: "active" | "suspended"
  ) => {
    const res = await fetch("/api/admin/overview", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_account_status", userId, accountStatus }),
    });
    if (res.ok) {
      toast({ kind: "success", title: `Account marked ${accountStatus}` });
      await load();
    } else {
      const err = await res.json().catch(() => ({}));
      toast({ kind: "error", title: "Action failed", description: err.error });
    }
  };

  const resolveMisuse = async (
    reportId: string,
    status: "investigating" | "resolved" | "dismissed"
  ) => {
    const res = await fetch("/api/admin/overview", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_misuse_report",
        reportId,
        status,
        adminNotes: `Reviewed via Admin Console (${status})`,
      }),
    });
    if (res.ok) {
      toast({ kind: "success", title: `Report updated: ${status}` });
      await load();
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  if (error || !data) {
    return (
      <Card className="p-8 text-center space-y-2">
        <Shield className="w-8 h-8 text-rose-500 mx-auto" />
        <h1 className="text-lg font-semibold">Restricted Administrator Portal</h1>
        <p className="text-sm text-[var(--text-secondary)]">{error}</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          System Administrator Console
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Operational statistics, account lifecycle controls, security event monitoring,
          and misuse review. Administrators do not have application-level access to
          decrypt private user documents.
        </p>
      </div>

      {/* Operational Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--border)] rounded-xl bg-[var(--surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]">
        <div className="p-5 space-y-1">
          <p className="text-xs font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Registered Accounts
          </p>
          <p className="text-2xl font-semibold tabular-nums">{data.stats.totalUsers}</p>
          <p className="text-xs text-emerald-500">
            {data.stats.mfaEnabledUsers} MFA enabled
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Active Estates
          </p>
          <p className="text-2xl font-semibold tabular-nums">{data.stats.totalEstates}</p>
          <p className="text-xs text-[var(--text-secondary)]">
            {formatBytes(data.stats.totalEncryptedStorageBytes)} encrypted
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Emergency Requests
          </p>
          <p className="text-2xl font-semibold tabular-nums">
            {data.stats.pendingAccessRequests} pending
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {data.stats.grantedAccessRequests} granted
          </p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Security Alerts
          </p>
          <p className="text-2xl font-semibold tabular-nums">
            {data.stats.deniedSecurityEvents} denied events
          </p>
          <p className="text-xs text-amber-400">
            {data.stats.openMisuseReports} open misuse reports
          </p>
        </div>
      </div>

      {/* Account Management */}
      <Card className="space-y-3 overflow-x-auto">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-500" />
          Account Status Management
        </h2>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
              <th scope="col" className="py-2 pr-4">User</th>
              <th scope="col" className="py-2 pr-4">Role</th>
              <th scope="col" className="py-2 pr-4">Status</th>
              <th scope="col" className="py-2 pr-4">MFA</th>
              <th scope="col" className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {data.users.map((u) => (
              <tr key={u.id}>
                <td className="py-2.5 pr-4">
                  <p className="font-medium">{u.full_name}</p>
                  <p className="text-[var(--text-secondary)]">{u.email}</p>
                </td>
                <td className="py-2.5 pr-4">{u.platform_role}</td>
                <td className="py-2.5 pr-4">
                  <Badge tone={u.account_status === "active" ? "emerald" : "rose"}>
                    {u.account_status}
                  </Badge>
                </td>
                <td className="py-2.5 pr-4">{u.mfa_enabled ? "Yes" : "No"}</td>
                <td className="py-2.5 text-right">
                  {u.platform_role !== "admin" &&
                    (u.account_status === "active" ? (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setAccountStatus(u.id, "suspended")}
                      >
                        Suspend
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setAccountStatus(u.id, "active")}
                      >
                        Reactivate
                      </Button>
                    ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Misuse & Security Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="space-y-3">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-amber-400" />
            Reported Misuse Queue
          </h2>
          {data.misuseReports.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              No misuse reports submitted.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.misuseReports.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs space-y-2"
                >
                  <div className="flex justify-between">
                    <Badge tone="amber">{m.category.replaceAll("_", " ")}</Badge>
                    <Badge tone="zinc">{m.status}</Badge>
                  </div>
                  <p>{m.details}</p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => resolveMisuse(m.id, "investigating")}
                    >
                      Investigate
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => resolveMisuse(m.id, "resolved")}
                    >
                      Resolve
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-500" />
            Recent Security Audit Events
          </h2>
          <div className="divide-y divide-[var(--border)] max-h-80 overflow-y-auto">
            {data.auditLogs.slice(0, 20).map((l) => (
              <div key={l.id} className="py-2 flex justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-mono">{l.action}</span>
                  <p className="text-[var(--text-secondary)] truncate">{l.actor_email}</p>
                </div>
                <div className="text-right shrink-0">
                  <Badge tone={l.status === "success" ? "emerald" : "rose"}>
                    {l.status}
                  </Badge>
                  <p className="text-[10px] text-[var(--text-secondary)] mt-0.5">
                    {formatDateTime(l.created_at, localeForLanguage(language))}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
