"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Plus,
  UserCheck, Vault, Users, Clock, Network,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { WorkspaceLoader } from "@/components/layout/workspace-loader";
import { useToast } from "@/components/providers/toast-provider";
import { formatBytes, formatDateTime, formatRelativeDays } from "@/lib/utils";
import type { ReadinessReport } from "@/lib/services/readiness";
import type { TrustGraphData } from "@/lib/services/trust-graph";

interface OverviewData {
  user: { full_name: string; preferred_name: string | null; email: string };
  estate: {
    id: string;
    name: string;
    status: string;
    storage_used_bytes: number;
    storage_quota_bytes: number;
  };
  metrics: {
    totalAssets: number;
    totalEncryptedFiles: number;
    totalBeneficiaries: number;
    acceptedBeneficiaries: number;
    totalVerifiers: number;
    acceptedVerifiers: number;
  };
  readiness: ReadinessReport;
  checkinSettings: {
    interval_days: number;
    next_checkin_due_at: string;
    status: string;
  } | null;
  categoryDistribution: Array<{ name: string; count: number }>;
  pendingActions: Array<{
    id: string;
    title: string;
    severity: "info" | "warning" | "critical";
    href: string;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    actor_email: string;
    status: string;
    created_at: string;
  }>;
  trustGraph: TrustGraphData;
}

export default function OwnerDashboardPage() {
  const { toast } = useToast();
  const [data, setData] = useState<OverviewData | null>(null);
  const [missingEstate, setMissingEstate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [checkingIn, setCheckingIn] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/dashboard/overview")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const overview = await res.json();
          if (cancelled) return;
          setMissingEstate(overview.estate === null);
          setData(overview.estate ? overview : null);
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
    if (!data) return;
    setCheckingIn(true);
    const res = await fetch("/api/checkins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estateId: data.estate.id }),
    });
    setCheckingIn(false);
    if (res.ok) {
      toast({
        kind: "success",
        title: "Safety check-in confirmed",
        description: "Your next safety check-in has been scheduled.",
      });
      await load();
    } else {
      toast({ kind: "error", title: "Could not confirm check-in" });
    }
  };

  if (loading) return <WorkspaceLoader label="Loading your estate" />;

  if (missingEstate) return <Card>No primary estate is linked to this account.</Card>;

  if (!data) {
    return (
      <Card>
        <p className="text-sm text-[var(--text-secondary)]">
          Unable to load estate overview.
        </p>
        <Button onClick={() => { setLoading(true); load(); }}>Try again</Button>
      </Card>
    );
  }

  const firstName = data.user.preferred_name || data.user.full_name.split(" ")[0];

  const reminders = [...data.pendingActions].sort(
    (a, b) => Number(b.severity === "critical") - Number(a.severity === "critical")
  );
  const next = data.readiness.breakdown.find((item) => !item.completed);
  const shortcuts = [
    { label: "Digital Vault", icon: Vault, href: "vault", value: data.metrics.totalAssets, detail: "Assets" },
    { label: "Beneficiaries", icon: Users, href: "beneficiaries", value: data.metrics.totalBeneficiaries, detail: "People listed" },
    { label: "Trusted Verifiers", icon: UserCheck, href: "verifiers", value: data.metrics.acceptedVerifiers, detail: "Active verifiers" },
    { label: "Safety Check-ins", icon: Clock, href: "checkins", value: formatRelativeDays(data.checkinSettings?.next_checkin_due_at), detail: "Next check-in" },
  ];

  return (
    <div className="estate-arrival space-y-7 sm:space-y-9 [overflow-wrap:anywhere]">
      {/* Header Greeting */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              Welcome back, {firstName}
            </h1>
            <Badge
              tone={
                data.estate.status === "active"
                  ? "emerald"
                  : data.estate.status === "access_released"
                    ? "sky"
                    : "amber"
              }
            >
              {data.estate.status.replaceAll("_", " ")}
            </Badge>
          </div>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {data.estate.name} • {formatBytes(data.estate.storage_used_bytes)} encrypted of{" "}
            {formatBytes(data.estate.storage_quota_bytes)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 max-[380px]:[&>*]:w-full">
          <Button
            id="check-in"
            className="scroll-mt-24"
            variant="secondary"
            size="lg"
            onClick={confirmCheckin}
            disabled={checkingIn}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            {checkingIn ? "Confirming..." : "Confirm Check-in"}
          </Button>
          <Link href="/dashboard/vault/new" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-500 px-5 text-sm font-medium text-zinc-950 hover:bg-emerald-400">
              <Plus className="w-4 h-4" />
              Add Asset
          </Link>
        </div>
      </div>

      <nav aria-label="Quick access" className="grid grid-cols-2 gap-3 xl:grid-cols-4 sm:gap-4">
        {shortcuts.map(({ label, icon: Icon, href, value, detail }) => (
          <Link key={href} href={`/dashboard/${href}`} className="de-card group flex flex-col gap-4 p-4 sm:p-5 transition-colors hover:border-emerald-500/60">
            <span className="flex items-center justify-between">
              <Icon className="size-5 text-[var(--accent-hover)]" />
              <ArrowRight className="size-4 text-[var(--text-secondary)] motion-safe:transition-transform group-hover:translate-x-1" />
            </span>
            <span className="text-sm font-medium">{label}</span>
            <span className="mt-auto flex flex-wrap items-baseline gap-x-2">
              <strong className="text-xl font-semibold">{value}</strong>
              <span className="text-xs text-[var(--text-secondary)]">{detail}</span>
            </span>
          </Link>
        ))}
      </nav>

      <div className="grid items-start gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="space-y-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Estate Readiness Score</h2>
            <Badge tone="emerald">{data.readiness.tier}</Badge>
          </div>
          <div className="flex items-center gap-5">
            <p className="text-3xl font-semibold tabular-nums">{data.readiness.score}<span className="text-base font-normal text-[var(--text-secondary)]"> / 100</span></p>
            <div className="h-2 flex-1 rounded-full bg-[var(--surface-muted)]">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${data.readiness.score}%` }} />
            </div>
          </div>
          {next ? (
            <Link href={next.href} className="flex items-center justify-between gap-4 rounded-xl bg-[var(--accent-soft)] p-4 hover:underline">
              <span className="space-y-1">
                <span className="block text-xs font-semibold">Suggested next step</span>
                <span className="block text-sm">{next.suggestion}</span>
              </span>
              <ArrowRight className="size-4 shrink-0" />
            </Link>
          ) : <p>All setup steps are complete.</p>}
          <details>
            <summary className="cursor-pointer py-2 text-sm font-medium">Full setup checklist</summary>
            {data.readiness.breakdown.map((item) => (
              <Link key={item.id} href={item.href} className="flex justify-between gap-3 border-t border-[var(--border)] py-3 text-sm hover:underline">
                <span>{item.label}<span className="block text-[var(--text-secondary)]">{item.suggestion}</span></span>
                <span>{item.points}/{item.maxPoints}</span>
              </Link>
            ))}
          </details>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{data.readiness.disclaimer}</p>
        </Card>

        <div className="space-y-5">
          <Card className="space-y-3 sm:p-6">
            <h2 className="text-lg font-semibold">Security reminders</h2>
            {data.pendingActions.length === 0 && <p className="text-sm text-[var(--text-secondary)]">No pending security actions.</p>}
            {reminders.map((act) => (
              <Link key={act.id} href={act.href} className="flex min-h-11 items-center gap-3 text-sm hover:underline">
                <AlertTriangle aria-hidden className={act.severity === "critical" ? "size-4 shrink-0 text-rose-500" : "size-4 shrink-0 text-amber-500"} />
                <span className="sr-only">{act.severity}</span>{act.id === "mfa" ? "Set up two-step sign-in"
                  : act.id === "verifiers" ? "Invite more trusted verifiers" : act.title}
                <ArrowRight className="ml-auto size-4 shrink-0" />
              </Link>
            ))}
          </Card>
          <Link href="/dashboard/trust-graph" className="de-card flex items-center gap-4 p-5 hover:border-emerald-500/60">
            <Network className="size-5 shrink-0 text-[var(--accent-hover)]" />
            <span className="text-sm font-semibold">Trust Graph<span className="mt-1 block font-normal text-[var(--text-secondary)]">See who has access to each asset.</span></span>
            <ArrowRight className="ml-auto size-4 shrink-0" />
          </Link>
          {data.categoryDistribution.length > 0 && (
            <details className="de-card px-5 py-4 text-sm">
              <summary className="cursor-pointer font-medium">Assets by category</summary>
              {data.categoryDistribution.map(({name, count}) => (
                <div key={name} className="mt-3 flex justify-between gap-3"><span>{name}</span><strong>{count}</strong></div>
              ))}
            </details>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold flex flex-wrap items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-500" />
            Recent activity
          </h2>
          <Link
            href="/dashboard/activity"
            className="text-sm text-[var(--accent-hover)] hover:underline"
          >
            View all
          </Link>
        </div>
        {data.recentActivity.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">No recorded activity yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {data.recentActivity.slice(0, 3).map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={log.status === "success" ? "emerald" : "rose"}>
                    {log.status}
                  </Badge>
                  <span className="font-medium">{log.action.replaceAll("_", " ").toLowerCase()}</span>
                  <span className="text-[var(--text-secondary)]">by {log.actor_email}</span>
                </div>
                <span className="text-[var(--text-secondary)]">
                  {formatDateTime(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
