"use client";

import React, { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";
import type { AuditLogEntry } from "@/types/database";

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [cursor, setCursor] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: "30" });
    if (cursor) params.set("cursor", cursor);
    fetch("/api/audit-logs?" + params, { signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error();
        const page = await res.json();
        if (controller.signal.aborted) return;
        setLogs(previous => cursor ? [...previous, ...page.logs] : page.logs);
        setNext(page.nextCursor);
        setFailed(false);
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cursor, retry]);

  if (loading && !logs.length) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Security &amp; Audit Logs</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Append-only security ledger enforced by database triggers. Never records
          decrypted file contents or passwords.
        </p>
      </div>

      {failed && <p role="alert">Could not load audit events. <Button onClick={() => { setLoading(true); setRetry(n => n + 1); }}>Retry</Button></p>}
      {logs.length === 0 && !failed ? (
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
      {next && !failed && <Button disabled={loading} onClick={() => { setLoading(true); setCursor(next); }}>Load older events</Button>}
    </div>
  );
}
