"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Mail } from "lucide-react";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";
import type { NotificationItem } from "@/types/database";

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/notifications")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setItems(data.notifications || []);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const markAll = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await load();
  };

  const markOne = async (id: string) => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationId: id }),
    });
    await load();
  };

  if (loading) return <Skeleton className="h-80 w-full" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Notifications &amp; Email Simulator
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Real-time security alerts. When external SMTP/Resend credentials are not
            configured, email dispatches appear clearly labeled as Dev Simulator messages.
          </p>
        </div>
        {items.some((n) => !n.is_read) && (
          <Button variant="secondary" size="sm" onClick={markAll}>
            <CheckCheck className="w-4 h-4" />
            Mark All Read
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-5 h-5" />}
          title="No notifications"
          description="Safety check-in reminders, invitations, and verification alerts appear here."
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card
              key={n.id}
              className={`space-y-2 ${!n.is_read ? "border-emerald-500/40" : ""}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!n.is_read && <Badge tone="emerald">Unread</Badge>}
                  <Badge tone="zinc">{n.type.replaceAll("_", " ")}</Badge>
                  {n.delivery_channel === "dev_simulator" && (
                    <Badge tone="amber">Dev Email Simulator</Badge>
                  )}
                </div>
                <span className="text-xs text-[var(--text-secondary)]">
                  {formatDateTime(n.created_at)}
                </span>
              </div>
              <h3 className="text-sm font-semibold">{n.title}</h3>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {n.message}
              </p>
              {n.email_preview && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-2.5 text-[11px] text-[var(--text-secondary)] flex items-start gap-2">
                  <Mail className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>{n.email_preview}</span>
                </div>
              )}
              <div className="flex items-center gap-3 pt-1">
                {n.action_url && (
                  <Link
                    href={n.action_url}
                    className="text-xs text-emerald-400 hover:underline"
                  >
                    Open Action Link
                  </Link>
                )}
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markOne(n.id)}
                    className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Mark as read
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
