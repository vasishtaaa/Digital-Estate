"use client";

import React, { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { Badge, Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import type { AuditLogEntry } from "@/types/database";

export default function ActivityLogsPage() {
  const { t } = useAccessibility();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [chainValid, setChainValid] = useState<boolean | null>(null);
  const [chainedCount, setChainedCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/audit-logs")
      .then((r) => (r.ok ? r.json() : { logs: [] }))
      .then((d) => {
        setLogs(d.logs || []);
        if (d.chainStatus) {
          setChainValid(Boolean(d.chainStatus.valid));
          setChainedCount(Number(d.chainStatus.chainedEntries ?? 0));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("securityAuditLogs")}</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {t("auditLogDescription")}
          </p>
        </div>
        {chainValid !== null && (
          <Badge tone={chainValid ? "emerald" : "rose"}>
            {chainValid
              ? `${t("hashChainVerified")} (${chainedCount})`
              : t("hashChainTamperingDetected")}
          </Badge>
        )}
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={<Activity className="w-5 h-5" />}
          title={t("noAuditEvents")}
          description={t("noAuditEventsDescription")}
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
                <th className="py-2.5 pr-4">{t("timestamp")}</th>
                <th className="py-2.5 pr-4">{t("actor")}</th>
                <th className="py-2.5 pr-4">{t("action")}</th>
                <th className="py-2.5 pr-4">{t("resource")}</th>
                <th className="py-2.5">{t("status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 pr-4 text-[var(--text-secondary)] whitespace-nowrap">
                    {formatDateTime(l.created_at)}
                  </td>
                  <td className="py-2.5 pr-4">
                    <span className="font-medium">{l.actor_email}</span>
                    <span className="text-[var(--text-secondary)] ml-1">
                      ({l.actor_role})
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 font-mono">{l.action}</td>
                  <td className="py-2.5 pr-4 text-[var(--text-secondary)]">
                    {l.resource_type}: {l.resource_id.slice(0, 14)}
                  </td>
                  <td className="py-2.5">
                    <Badge tone={l.status === "success" ? "emerald" : "rose"}>
                      {l.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
