"use client";

import { useEffect, useState } from "react";
import { AuditTimeline } from "@/components/estate/audit-timeline";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import type { AuditLogEntry } from "@/types/database";

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: "30" });
    if (cursor) params.set("cursor", cursor);
    fetch("/api/audit-logs?" + params, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const page: { logs: AuditLogEntry[]; nextCursor: string | null } = await response.json();
        if (controller.signal.aborted) return;
        setLogs((previous) => cursor ? [...previous, ...page.logs] : page.logs);
        setNow(Date.now());
        setNext(page.nextCursor);
        setFailed(false);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cursor, retry]);

  return (
    <div className="space-y-5">
      <PageHeader heading="Security & Audit Logs" description="Review recorded activity for files, people, and access requests." />
      {failed && <Callout tone="danger" role="alert" heading="Could not load activity">
        <Button type="button" variant="secondary" onClick={() => { setLoading(true); setRetry((value) => value + 1); }}>Try again</Button>
      </Callout>}
      {loading && !logs.length ? <Skeleton className="h-80" /> : <AuditTimeline now={now} logs={logs} sticky="top-16" />}
      {next && !failed && <Button type="button" variant="secondary" loading={loading} onClick={() => { setLoading(true); setCursor(next); }}>Load older events</Button>}
    </div>
  );
}
