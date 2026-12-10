"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  FieldLabel,
  Input,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { formatDateTime } from "@/lib/utils";
import type { CheckinHistoryItem, CheckinSettings } from "@/types/database";

export default function CheckinsPage() {
  const { toast } = useToast();
  const [estateId, setEstateId] = useState("");
  const [settings, setSettings] = useState<CheckinSettings | null>(null);
  const [history, setHistory] = useState<CheckinHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [preset, setPreset] = useState<CheckinSettings["interval_preset"]>("30");
  const [customDays, setCustomDays] = useState(45);
  const [graceDays, setGraceDays] = useState(7);
  const [requiredApprovals, setRequiredApprovals] = useState(2);
  const [waitingHours, setWaitingHours] = useState(48);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/checkins")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setEstateId(data.estate?.id ?? "");
          setSettings(data.settings);
          setHistory(data.history || []);
          if (data.settings) {
            setPreset(data.settings.interval_preset);
            setCustomDays(data.settings.interval_days);
            setGraceDays(data.settings.grace_period_days);
            setRequiredApprovals(data.settings.required_verifier_approvals);
            setWaitingHours(data.settings.waiting_period_hours);
          }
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

  const confirmCheckin = async () => {
    const res = await fetch("/api/checkins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estateId }),
    });
    if (res.ok) {
      toast({ kind: "success", title: "Safety check-in confirmed" });
      await load();
    }
  };

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/checkins", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        estateId,
        intervalPreset: preset,
        customIntervalDays: preset === "custom" ? Number(customDays) : undefined,
        gracePeriodDays: Number(graceDays),
        requiredVerifierApprovals: Number(requiredApprovals),
        waitingPeriodHours: Number(waitingHours),
      }),
    });
    if (res.ok) {
      toast({ kind: "success", title: "Dead Man's Switch configuration saved" });
      await load();
    } else {
      const err = await res.json().catch(() => ({}));
      toast({ kind: "error", title: "Save failed", description: err.error });
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Dead Man&apos;s Switch &amp; Safety Check-ins
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Periodic safety confirmations and multi-person verification thresholds.
          </p>
        </div>
        <Button onClick={confirmCheckin}>
          <CheckCircle2 className="w-4 h-4" />
          Confirm I Am Safe Now
        </Button>
      </div>

      <Card className="border-emerald-500/30 bg-emerald-500/5 flex items-start gap-3 text-xs">
        <ShieldAlert className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <p className="text-[var(--text-secondary)] leading-relaxed">
          <strong className="text-[var(--text-primary)]">Zero Auto-Release Policy:</strong>{" "}
          A missed check-in is NEVER treated as proof of death and NEVER automatically
          releases private documents. After the grace period expires, your estate enters{" "}
          <em>Verification Required</em> and notifies your trusted verifiers.
        </p>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="space-y-3">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-500" />
            Current Schedule Status
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Switch State</span>
              <Badge
                tone={
                  settings?.status === "active"
                    ? "emerald"
                    : settings?.status === "overdue"
                      ? "amber"
                      : "rose"
                }
              >
                {settings?.status.replaceAll("_", " ") ?? "active"}
              </Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Interval</span>
              <span>{settings?.interval_days ?? 30} days</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Next Check-in Due</span>
              <span>{formatDateTime(settings?.next_checkin_due_at)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Last Confirmed</span>
              <span>{formatDateTime(settings?.last_checkin_at)}</span>
            </div>
            {settings?.grace_expires_at && (
              <div className="flex justify-between text-amber-400">
                <span>Grace Period Ends</span>
                <span>{formatDateTime(settings.grace_expires_at)}</span>
              </div>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <form onSubmit={saveConfig} className="space-y-4">
            <h2 className="text-base font-semibold">Check-in &amp; Verification Rules</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="preset">Check-in Interval</FieldLabel>
                <Select
                  id="preset"
                  value={preset}
                  onChange={(e) =>
                    setPreset(e.target.value as CheckinSettings["interval_preset"])
                  }
                >
                  <option value="7">Every 7 days</option>
                  <option value="15">Every 15 days</option>
                  <option value="30">Every 30 days</option>
                  <option value="60">Every 60 days</option>
                  <option value="90">Every 90 days</option>
                  <option value="custom">Custom interval</option>
                </Select>
              </div>
              {preset === "custom" ? (
                <div>
                  <FieldLabel htmlFor="customDays">Custom Days (1–365)</FieldLabel>
                  <Input
                    id="customDays"
                    type="number"
                    min={1}
                    max={365}
                    value={customDays}
                    onChange={(e) => setCustomDays(Number(e.target.value))}
                  />
                </div>
              ) : (
                <div>
                  <FieldLabel htmlFor="graceDays">Grace Period (Days)</FieldLabel>
                  <Input
                    id="graceDays"
                    type="number"
                    min={1}
                    max={60}
                    value={graceDays}
                    onChange={(e) => setGraceDays(Number(e.target.value))}
                  />
                </div>
              )}
              <div>
                <FieldLabel htmlFor="quorum">
                  Required Verifier Approvals (Default: 2)
                </FieldLabel>
                <Input
                  id="quorum"
                  type="number"
                  min={1}
                  max={10}
                  value={requiredApprovals}
                  onChange={(e) => setRequiredApprovals(Number(e.target.value))}
                />
              </div>
              <div>
                <FieldLabel htmlFor="waiting">
                  Waiting Period After Approval (Hours)
                </FieldLabel>
                <Input
                  id="waiting"
                  type="number"
                  min={0}
                  max={720}
                  value={waitingHours}
                  onChange={(e) => setWaitingHours(Number(e.target.value))}
                />
              </div>
            </div>
            <Button type="submit">Update Check-in Rules</Button>
          </form>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-base font-semibold">Check-in History</h2>
        {history.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">No check-in history yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {history.map((h) => (
              <div
                key={h.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Badge tone={h.action === "confirmed" ? "emerald" : "amber"}>
                    {h.action}
                  </Badge>
                  <span>{h.notes}</span>
                </div>
                <span className="text-[var(--text-secondary)] shrink-0">
                  {formatDateTime(h.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
