"use client";

import React, { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { Badge, Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";
import type { AuditLogEntry } from "@/types/database";

export default function ActivityLogsPage() {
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
          <h1 className="text-2xl font-semibold tracking-tight">Security &amp; Audit Logs</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Append-only, SHA-256 hash-chained security ledger enforced by database triggers.
            Never records decrypted file contents or passwords.
          </p>
        </div>
        {chainValid !== null && (
          <Badge tone={chainValid ? "emerald" : "rose"}>
            {chainValid
              ? `Hash Chain Verified (${chainedCount})`
              : "Hash Chain Tampering Detected"}
          </Badge>
        )}
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={<Activity className="w-5 h-5" />}
          title="No audit events recorded"
          description="Actions across authentication, uploads, permissions, and verification will appear here."
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
                <th className="py-2.5 pr-4">Timestamp</th>
                <th className="py-2.5 pr-4">Actor</th>
                <th className="py-2.5 pr-4">Action</th>
                <th className="py-2.5 pr-4">Resource</th>
                <th className="py-2.5">Status</th>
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
