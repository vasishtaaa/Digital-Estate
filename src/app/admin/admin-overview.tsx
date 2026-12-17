"use client";

import { useEffect, useState } from "react";
import { Activity, Database, Search, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import { Badge, Button, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { ConfirmedAction } from "@/components/estate/confirmed-action";
import { formatBytes, formatDateTime } from "@/lib/utils";
import styles from "./admin.module.css";

interface OverviewData {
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
    mfa_enabled: boolean;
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
  }>;
}

export function AdminOverview({ readOnly }: { readOnly: boolean }) {
  const { toast } = useToast();
  const [result, setResult] = useState<{ data: OverviewData } | { error: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [updating, setUpdating] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [auditLimit, setAuditLimit] = useState(20);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/overview", { signal: controller.signal })
      .then(async (res) => {
        const body = await res.json();
        if (controller.signal.aborted) return;
        setResult(res.ok ? { data: body } : { error: body.error || "Couldn’t load the admin overview." });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ error: "Couldn’t load the admin overview." });
      })
      .finally(() => {
        if (!controller.signal.aborted) setUpdating(false);
      });
    return () => controller.abort();
  }, [reloadKey]);

  const update = async (action: Record<string, string>, successTitle: string) => {
    setUpdating(true);
    const res = await fetch("/api/admin/overview", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action),
    }).catch(() => null);
    if (res?.ok) {
      toast({ kind: "success", title: successTitle });
      setReloadKey((key) => key + 1);
    } else {
      const error = await res?.json().catch(() => ({}));
      toast({ kind: "error", title: "Action failed", description: error?.error });
      setUpdating(false);
    }
  };

  const setAccountStatus = (userId: string, accountStatus: "active" | "suspended") => {
    return update({ action: "set_account_status", userId, accountStatus }, `Account marked ${accountStatus}`);
  };

  const resolveMisuse = (reportId: string, status: "investigating" | "resolved") => {
    return update({
      action: "update_misuse_report",
      reportId,
      status,
      adminNotes: `Reviewed via Admin Console (${status})`,
    }, `Report updated: ${status}`);
  };

  if (!result) return <div role="status" aria-label="Loading admin overview"><Skeleton className="h-64 w-full" /></div>;

  if ("error" in result) {
    return (
      <div className={`${styles.section} space-y-3 p-5`}>
        <p role="alert">{result.error}</p>
        <Button variant="secondary" onClick={() => {
          setResult(null);
          setReloadKey((key) => key + 1);
        }}>Try again</Button>
      </div>
    );
  }

  const { data } = result;
  const query = accountSearch.trim().toLowerCase();
  const visibleAccounts = data.users.filter(user =>
    user.full_name.toLowerCase().includes(query) || user.email.toLowerCase().includes(query)
  );
  const metrics = [
    { label: "Registered accounts", value: data.stats.totalUsers, detail: `${data.stats.mfaEnabledUsers} with MFA enabled`, icon: Users },
    { label: "Estates", value: data.stats.totalEstates, detail: `${formatBytes(data.stats.totalEncryptedStorageBytes)} encrypted storage`, icon: Database },
    { label: "Pending access requests", value: data.stats.pendingAccessRequests, detail: `${data.stats.grantedAccessRequests} granted`, icon: ShieldCheck },
    { label: "Denied security events", value: data.stats.deniedSecurityEvents, detail: `${data.stats.openMisuseReports} open misuse reports`, icon: ShieldAlert },
  ];

  return (
    <div className="space-y-6">
      <dl aria-label="Platform metrics" className={styles.metrics}>
        {metrics.map(({ label, value, detail, icon: Icon }) => (
          <div key={label} className={styles.metric}>
            <Icon size={18} aria-hidden="true" className="mb-3 text-[var(--accent-hover)]" />
            <dt className="text-sm font-medium text-[var(--text-secondary)]">{label}</dt>
            <dd className="mt-1 text-3xl font-semibold tabular-nums">{value}</dd>
            <dd className="mt-1 text-xs text-[var(--text-secondary)]">{detail}</dd>
          </div>
        ))}
      </dl>

      <section id="accounts" aria-labelledby="accounts-heading" className={styles.section}>
        <div className={styles.tableHeader}>
          <div>
            <h2 id="accounts-heading" className="text-lg font-semibold">Account management</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{data.stats.activeUsers} active · {data.stats.suspendedUsers} suspended</p>
          </div>
          <label className={styles.search}>
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search accounts</span>
            <input type="search" placeholder="Search by name or email" value={accountSearch} onChange={event => setAccountSearch(event.target.value)} />
          </label>
        </div>
        <div className="overflow-x-auto rounded-b-xl" role="region" aria-label="User accounts table" tabIndex={0}>
          <table className="w-full min-w-[34rem] text-left text-sm [&_th]:px-4 [&_td]:px-4">
            <thead>
              <tr className="border-y border-[var(--border)] bg-[var(--surface-muted)] text-xs text-[var(--text-secondary)]">
                <th scope="col" className="py-2">User</th>
                <th scope="col" className="py-2">Role</th>
                <th scope="col" className="py-2">Status</th>
                <th scope="col" className="py-2">MFA</th>
                {!readOnly && <th scope="col" className="py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {visibleAccounts.length === 0 && (
                <tr><td colSpan={readOnly ? 4 : 5} className="py-5 text-[var(--text-secondary)]">No matching accounts.</td></tr>
              )}
              {visibleAccounts.map((u) => (
                <tr key={u.id}>
                  <td className="py-3">
                    <p className="font-medium">{u.full_name}</p>
                    <p className="text-[var(--text-secondary)]">{u.email}</p>
                  </td>
                  <td className="py-3 capitalize">{u.platform_role}</td>
                  <td className="py-3">
                    <Badge tone={u.account_status === "active" ? "emerald" : "rose"}
                      className={u.account_status === "active" ? styles.positive : styles.negative}>
                      {u.account_status}
                    </Badge>
                  </td>
                  <td className="py-3">{u.mfa_enabled ? "Yes" : "No"}</td>
                  {!readOnly && (
                    <td className="py-3 text-right">
                      {u.platform_role !== "admin" &&
                        (u.account_status === "active" ? (
                          <ConfirmedAction trigger={<Button size="sm" variant="danger" disabled={updating}>Suspend</Button>}
                            heading={`Suspend ${u.full_name}?`} consequence="This account will lose access until it is reactivated."
                            confirmLabel="Suspend account" onConfirm={() => setAccountStatus(u.id, "suspended")} />
                        ) : (
                          <ConfirmedAction trigger={<Button size="sm" variant="secondary" disabled={updating}>Reactivate</Button>}
                            heading={`Reactivate ${u.full_name}?`} consequence="This account will be able to sign in again."
                            confirmLabel="Reactivate account" onConfirm={() => setAccountStatus(u.id, "active")} />
                        ))}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section id="misuse" aria-labelledby="misuse-heading" className={`${styles.section} space-y-3 p-4 sm:p-5`}>
          <h2 id="misuse-heading" className="flex items-center gap-2 text-lg font-semibold">
            <ShieldAlert size={18} aria-hidden="true" className="text-[var(--accent-hover)]" />
            Misuse reports
          </h2>
          {data.misuseReports.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              {readOnly ? "Misuse reports are unavailable in demo mode." : "No misuse reports submitted."}
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.misuseReports.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs space-y-2"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <Badge tone="amber" className={styles.warning}>{m.category.replaceAll("_", " ")}</Badge>
                    <Badge tone="zinc">{m.status}</Badge>
                  </div>
                  <p className="wrap-anywhere">{m.details}</p>
                  {!readOnly && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={updating}
                        onClick={() => resolveMisuse(m.id, "investigating")}
                      >
                        Investigate
                      </Button>
                      <Button
                        size="sm"
                        disabled={updating}
                        className="bg-blue-700 text-white hover:bg-blue-600"
                        onClick={() => resolveMisuse(m.id, "resolved")}
                      >
                        Resolve
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section id="audit" aria-labelledby="audit-heading" className={`${styles.section} space-y-3 p-4 sm:p-5`}>
          <h2 id="audit-heading" className="flex items-center gap-2 text-lg font-semibold">
            <Activity size={18} aria-hidden="true" className="text-[var(--accent-hover)]" />
            Recent security audit events
          </h2>
          {data.auditLogs.length === 0 && (
            <p className="text-xs text-[var(--text-secondary)]">No audit events to display.</p>
          )}
          <div
            role="group"
            aria-label="Recent security audit events list"
            tabIndex={0}
            className="divide-y divide-[var(--border)] max-h-80 overflow-y-auto focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2"
          >
            {data.auditLogs.slice(0, auditLimit).map((l) => (
              <div key={l.id} className="py-2 flex justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-mono wrap-anywhere">{l.action}</span>
                  <p className="text-[var(--text-secondary)] truncate">{l.actor_email}</p>
                </div>
                <div className="text-right shrink-0">
                  <Badge tone={l.status === "success" ? "emerald" : "rose"}
                    className={l.status === "success" ? styles.positive : styles.negative}>
                    {l.status}
                  </Badge>
                  <p className="text-[10px] text-[var(--text-secondary)] mt-0.5">
                    {formatDateTime(l.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
          {data.auditLogs.length > auditLimit && (
            <Button size="sm" variant="secondary" onClick={() => setAuditLimit(limit => limit + 20)}>
              Show older events
            </Button>
          )}
        </section>
      </div>
    </div>
  );
}
