"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Plus,
  UserCheck,
} from "lucide-react";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";
import { TrustGraphCanvas } from "@/components/trust-graph/trust-graph-canvas";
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
  const [loading, setLoading] = useState(true);
  const [checkingIn, setCheckingIn] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/dashboard/overview")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) setData(await res.json());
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
        description: "Your next Dead Man's Switch schedule has been reset.",
      });
      await load();
    } else {
      toast({ kind: "error", title: "Could not confirm check-in" });
    }
  };

  if (loading) {
    return (
      <div role="status" className="space-y-6">
        <span className="sr-only">Loading estate overview</span>
        <Skeleton className="h-24 w-full" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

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

  return (
    <div className="space-y-6">
      {/* Header Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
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

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={confirmCheckin}
            disabled={checkingIn}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            {checkingIn ? "Confirming..." : "Confirm Check-in"}
          </Button>
          <Link href="/dashboard/vault/new">
            <Button size="sm">
              <Plus className="w-4 h-4" />
              Add Asset
            </Button>
          </Link>
        </div>
      </div>

      {/* Unified KPI Metric Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--border)] rounded-xl bg-[var(--surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]">
        <div className="p-5 space-y-1">
          <p className="text-xs font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Estate Readiness
          </p>
          <p className="text-2xl font-semibold tabular-nums">
            {data.readiness.score}
            <span className="text-sm font-normal text-[var(--text-secondary)]">/100</span>
          </p>
          <p className="text-xs text-emerald-500">{data.readiness.tier} Readiness</p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Encrypted Assets
          </p>
          <p className="text-2xl font-semibold tabular-nums">
            {data.metrics.totalAssets}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {data.metrics.totalEncryptedFiles} AES-256-GCM files
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Beneficiaries
          </p>
          <p className="text-2xl font-semibold tabular-nums">
            {data.metrics.totalBeneficiaries}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {data.metrics.acceptedBeneficiaries} accepted
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Next Safety Check-in
          </p>
          <p className="text-2xl font-semibold tabular-nums">
            {formatRelativeDays(data.checkinSettings?.next_checkin_due_at)}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {data.metrics.acceptedVerifiers} active verifiers
          </p>
        </div>
      </div>

      {/* Readiness Breakdown & Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Estate Readiness Score</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Transparent rule-based organizational indicator
              </p>
            </div>
            <Badge tone="emerald">{data.readiness.score} / 100</Badge>
          </div>

          <div className="h-2.5 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden border border-[var(--border)]">
            <div
              className="h-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${data.readiness.score}%` }}
            />
          </div>

          <div className="space-y-2.5">
            {data.readiness.breakdown.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3.5 py-2.5 hover:border-emerald-500/40 transition-colors"
              >
                <div className="min-w-0 pr-3">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {item.label}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {item.suggestion}
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-emerald-400 shrink-0">
                  {item.points}/{item.maxPoints}
                </span>
              </Link>
            ))}
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {data.readiness.disclaimer}
          </p>
        </Card>

        <Card className="space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <h2 className="text-base font-semibold">Asset Category Distribution</h2>
            {data.categoryDistribution.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-10 text-center">
                No assets added yet. Add insurance, financial, or property records to
                visualize distribution.
              </p>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.categoryDistribution}
                    layout="vertical"
                    margin={{ left: 4, right: 12, top: 4, bottom: 4 }}
                  >
                    <XAxis type="number" allowDecimals={false} hide />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={130}
                      tick={{ fill: "#a1a1aa", fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#18181b",
                        borderColor: "#27272a",
                        borderRadius: "0.5rem",
                        fontSize: "12px",
                      }}
                    />
                    <Bar dataKey="count" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                      {data.categoryDistribution.map((_, idx) => (
                        <Cell
                          key={idx}
                          fill={idx % 2 === 0 ? "#10b981" : "#38bdf8"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Pending Security Actions */}
          <div className="space-y-2 border-t border-[var(--border)] pt-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Pending Security Actions
            </p>
            {data.pendingActions.length === 0 ? (
              <p className="text-xs text-emerald-400">
                All recommended security controls are active.
              </p>
            ) : (
              data.pendingActions.map((act) => (
                <Link
                  key={act.id}
                  href={act.href}
                  className="flex items-center justify-between gap-2 text-xs rounded-lg border border-[var(--border)] p-2 hover:bg-zinc-500/10"
                >
                  <span className="flex items-center gap-2">
                    <AlertTriangle
                      className={`w-3.5 h-3.5 shrink-0 ${
                        act.severity === "critical"
                          ? "text-rose-400"
                          : "text-amber-400"
                      }`}
                    />
                    {act.title}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                </Link>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Trust Graph Preview */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Estate Trust Graph Preview</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Interactive permission relationships across assets, beneficiaries, and verifiers
            </p>
          </div>
          <Link href="/dashboard/trust-graph">
            <Button variant="secondary" size="sm">
              Expand Full Graph
            </Button>
          </Link>
        </div>
        <TrustGraphCanvas
          graph={data.trustGraph}
          heightClass="h-[380px]"
          showMiniMap={false}
        />
      </Card>

      {/* Recent Activity */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-500" />
            Recent Security &amp; Vault Activity
          </h2>
          <Link
            href="/dashboard/activity"
            className="text-xs text-emerald-500 hover:underline"
          >
            View full audit log
          </Link>
        </div>
        {data.recentActivity.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">No recorded activity yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {data.recentActivity.slice(0, 6).map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Badge tone={log.status === "success" ? "emerald" : "rose"}>
                    {log.status}
                  </Badge>
                  <span className="font-mono">{log.action}</span>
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
