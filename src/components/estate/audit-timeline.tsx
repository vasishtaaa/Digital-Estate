"use client";

import { useState } from "react";
import { Activity, FileKey2, ShieldCheck, Users, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { RelativeTime } from "@/components/ui/relative-time";
import { StatusPill } from "@/components/ui/status-pill";
import { Timeline, TimelineItem } from "@/components/ui/timeline";
import type { AuditLogEntry } from "@/types/database";

const categories = [
  { key: "all", label: "All events", icon: Activity },
  { key: "vault", label: "Vault", icon: FileKey2 },
  { key: "people", label: "People", icon: Users },
  { key: "requests", label: "Requests", icon: Vote },
  { key: "security", label: "Security", icon: ShieldCheck },
] as const;

const day = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });

function categoryFor(action: string) {
  if (/^(asset|file|vault|legacy_message)[._]/.test(action)) return categories[1];
  if (/^(beneficiary|verifier|invitation|permission)[._]/.test(action)) return categories[2];
  if (/^(access|request|verification|checkin)[._]/.test(action)) return categories[3];
  return categories[4];
}

function actionLabel(action: string) {
  const title = action.replace(/[_.]/g, " ");
  return title.charAt(0).toLocaleUpperCase() + title.slice(1);
}

function approvedMetadata(metadata: AuditLogEntry["metadata_json"]) {
  const allowed = ["decision", "status", "error_code", "file_count", "approvals", "required_approvals"];
  return allowed.flatMap((key) => {
    const value = metadata[key];
    const safe = typeof value === "number" && Number.isFinite(value)
      || typeof value === "boolean"
      || typeof value === "string" && /^[a-z_]{1,32}$/i.test(value);
    return safe ? [[key.replaceAll("_", " "), String(value)] as const] : [];
  });
}

function download(logs: readonly AuditLogEntry[]) {
  const rows = [["Time (UTC)", "Event", "Actor role", "Result"], ...logs.map((log) => [log.created_at, actionLabel(log.action), log.actor_role, log.status])];
  const csv = rows.map((row) => row.map((value) => {
    const safe = /^[\s=+\-@]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "digitalestate-activity.csv";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function AuditTimeline({ logs, now, sticky = "top-0" }: { logs: readonly AuditLogEntry[]; now: number; sticky?: string }) {
  const [filter, setFilter] = useState<(typeof categories)[number]["key"]>("all");
  const filtered = filter === "all" ? logs : logs.filter(({ action }) => categoryFor(action).key === filter);
  const groups = new Map<string, AuditLogEntry[]>();

  for (const log of filtered) {
    const date = new Date(log.created_at);
    const key = Number.isFinite(date.getTime()) ? day.format(date) : "Date unavailable";
    const entries = groups.get(key) ?? [];
    entries.push(log);
    groups.set(key, entries);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap gap-1" aria-label="Filter activity" role="group">
          {categories.map(({ key, label }) => (
            <Button key={key} type="button" variant={filter === key ? "outline" : "ghost"} size="sm" aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
            </Button>
          ))}
        </div>
        <Button type="button" variant="secondary" size="sm" disabled={!filtered.length} onClick={() => download(filtered)}>Export loaded events</Button>
      </div>
      {!filtered.length && <EmptyState title="No matching activity" description="Events in this category will appear here as they happen." />}
      {[...groups.entries()].map(([date, items]) => (
        <section key={date}>
          <h2 className={`sticky ${sticky} z-10 border-b border-line bg-bg py-2 text-sm font-semibold text-ink-muted`}>{date}</h2>
          <Timeline className="mt-3">
            {items.map((log) => {
              const { icon: Icon } = categoryFor(log.action);
              const metadata = approvedMetadata(log.metadata_json);
              const ipTail = log.ip_address?.slice(-4);
              return (
                <TimelineItem key={log.id} marker={<Icon className="size-3" />} className="space-y-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium">{actionLabel(log.action)}</p>
                    {log.integrity === "invalid" && <p role="alert">Integrity check failed</p>}
                    {log.integrity === "unavailable" && <p>Signature check unavailable</p>}
                    {log.integrity === "unsigned" && <p>Unsigned entry</p>}
                    <StatusPill tone={log.status === "success" ? "emerald" : "rose"}>{log.status}</StatusPill>
                  </div>
                  <p className="text-sm text-ink-muted">{log.actor_role.replaceAll("_", " ")} · <RelativeTime date={log.created_at} now={now} /></p>
                  {ipTail && <p className="text-xs text-ink-muted" title="The audit log records a network reference for account activity.">Network reference ····{ipTail}</p>}
                  {!!metadata.length && <details className="text-sm">
                    <summary className="cursor-pointer text-accent">Event details</summary>
                    <dl className="mt-1 space-y-1 rounded-lg bg-surface-muted p-2">
                      {metadata.map(([name, value]) => <div className="flex justify-between gap-2" key={name}><dt className="capitalize text-ink-muted">{name}</dt><dd>{value}</dd></div>)}
                    </dl>
                  </details>}
                </TimelineItem>
              );
            })}
          </Timeline>
        </section>
      ))}
    </div>
  );
}
