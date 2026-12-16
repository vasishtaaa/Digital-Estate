"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { RelativeTime } from "@/components/ui/relative-time";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { safeRelativePath } from "@/lib/safe-relative-path";
import type { NotificationItem } from "@/types/database";

const day = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" });

export default function NotificationsPage() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [now, setNow] = useState(0);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [marking, setMarking] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/notifications", { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!controller.signal.aborted) { setCursor(data.nextCursor); setItems(data.notifications); setNow(Date.now()); setError(""); }
    }).catch(() => { if (!controller.signal.aborted) setError("Could not load notifications."); });
    return () => controller.abort();
  }, [reload]);

  async function loadOlder() {
    if (!cursor || loadingOlder) return;
    setLoadingOlder(true);
    setError("");
    try {
      const response = await fetch("/api/notifications?cursor=" + encodeURIComponent(cursor));
      if (!response.ok) throw new Error();
      const data = await response.json();
      setItems(current => [...(current ?? []), ...data.notifications]);
      setCursor(data.nextCursor);
    } catch {
      setError("Could not load older notifications. Try again.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function mark(notificationId?: string) {
    setMarking(true);
    setError("");
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(notificationId ? { notificationId } : { markAll: true }),
      });
      if (!response.ok) throw new Error();
      setItems((current) => current?.map((item) => !notificationId || item.id === notificationId ? { ...item, is_read: true } : item) ?? null);
      router.refresh();
    } catch {
      setError("Could not mark notifications as read. Try again.");
    } finally {
      setMarking(false);
    }
  }

  const groups = new Map<string, NotificationItem[]>();
  for (const item of items ?? []) {
    const timestamp = Date.parse(item.created_at);
    const key = Number.isFinite(timestamp) ? day.format(timestamp) : "Date unavailable";
    const entries = groups.get(key) ?? [];
    entries.push(item);
    groups.set(key, entries);
  }

  return (
    <div className="space-y-5">
      <PageHeader heading="Notifications" description="Check-in reminders, invitations, and updates on access requests."
        action={items?.some((item) => !item.is_read) && <Button type="button" variant="secondary" loading={marking} disabled={loadingOlder} onClick={() => { void mark(); }}>Mark all read</Button>} />
      {error && <Callout tone="danger" role="alert">{error}{!items && <Button type="button" variant="secondary" onClick={() => { setError(""); setReload((value) => value + 1); }}>Try again</Button>}</Callout>}
      {!items && !error && <Skeleton className="h-60" />}
      {items?.length === 0 && <EmptyState title="No notifications" description="Updates will appear here when there’s something to review." />}
      {[...groups.entries()].map(([date, entries]) => (
        <section key={date} className="space-y-2">
          <h2 className="border-b border-line pb-2 font-sans text-xl font-semibold">{date}</h2>
          <ul className="divide-y divide-line">
            {entries.map((item) => {
              const link = safeRelativePath(item.action_url);
              return <li key={item.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  {!item.is_read && <StatusPill tone="emerald">Unread</StatusPill>}
                  {item.delivery_channel === "dev_simulator" && <Badge tone="amber">Dev Email Simulator</Badge>}
                  <RelativeTime date={item.created_at} now={now} className="text-xs text-ink-muted" />
                </div>
                <h3 className="flex items-start gap-2 text-base font-semibold"><Bell aria-hidden className="mt-1 size-4 shrink-0 text-accent" />{item.title}</h3>
                <p className="break-words text-sm text-ink-muted">{item.message}</p>
                {item.email_preview && <div className="flex items-start gap-2 rounded-lg bg-surface-muted p-2 text-sm text-ink-muted"><Mail aria-hidden className="mt-0.5 size-4 shrink-0" /><span className="min-w-0 break-words">{item.email_preview}</span></div>}
                <div className="flex flex-wrap items-center gap-2">
                  {link && <Link href={link} className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline">Open details</Link>}
                  {!item.is_read && <Button type="button" size="sm" variant="ghost" disabled={marking} onClick={() => { void mark(item.id); }}>Mark as read</Button>}
                </div>
              </li>;
            })}
          </ul>
        </section>
      ))}
      {cursor && <Button type="button" variant="secondary" loading={loadingOlder} disabled={marking} onClick={loadOlder}>
        Load older
      </Button>}
    </div>
  );
}
