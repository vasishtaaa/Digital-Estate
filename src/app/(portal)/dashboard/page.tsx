"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, Clock, Plus, UserCheck, Users, Vault } from "lucide-react";
import { CheckInRing } from "@/components/estate/check-in-ring";
import { EstateStatusRail } from "@/components/estate/estate-status-rail";
import { ReadinessScore } from "@/components/estate/readiness-score";
import { useToast } from "@/components/providers/toast-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { RelativeTime } from "@/components/ui/relative-time";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { formatBytes, formatRelativeDays } from "@/lib/utils";
import type { ReadinessReport } from "@/lib/services/readiness";
import type { AuditLogEntry, CheckinSettings, Estate } from "@/types/database";

interface Overview {
  user: { full_name: string; preferred_name: string | null };
  estate: Pick<Estate, "id" | "name" | "status" | "storage_used_bytes" | "storage_quota_bytes"> | null;
  metrics: { totalAssets: number; totalEncryptedFiles: number; totalBeneficiaries: number; acceptedVerifiers: number };
  readiness: ReadinessReport;
  releaseWaitingUntil: string | null;
  checkinSettings: CheckinSettings | null;
  pendingActions: Array<{ id: string; title: string; severity: "info" | "warning" | "critical"; href: string }>;
  recentActivity: AuditLogEntry[];
}

export default function OwnerDashboardPage() {
  const { toast } = useToast();
  const [workspace, setWorkspace] = useState<{ overview: Overview; now: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/dashboard/overview", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const overview: Overview = await response.json();
        if (!controller.signal.aborted) {
          setWorkspace({ overview, now: Date.now() });
          setFailed(false);
        }
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [reload]);

  const confirmCheckin = useCallback(async () => {
    const estate = workspace?.overview.estate;
    if (!estate || checkingIn) return;
    setCheckingIn(true);
    try {
      const response = await fetch("/api/checkins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estateId: estate.id }),
      });
      if (!response.ok) throw new Error();
      toast({ kind: "success", title: "Safety check-in confirmed", description: "Your next check-in has been scheduled." });
      setReload((current) => current + 1);
    } catch {
      toast({ kind: "error", title: "Could not confirm check-in", description: "Try again when you have a connection." });
    } finally {
      setCheckingIn(false);
    }
  }, [workspace, checkingIn, toast]);

  if (failed && !workspace) return (
    <Callout tone="danger" heading="Your estate couldn't load" role="alert">
      <p>Check your connection, then try again.</p>
      <Button type="button" variant="secondary" onClick={() => { setFailed(false); setReload((current) => current + 1); }}>Try again</Button>
    </Callout>
  );

  if (!workspace) return (
    <div aria-label="Loading your estate" role="status" className="space-y-4">
      <Skeleton className="h-14 w-3/4" />
      <Skeleton className="h-44 w-full" />
      <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-52" /><Skeleton className="h-52" /></div>
    </div>
  );

  const { overview, now } = workspace;
  const { estate, checkinSettings, metrics } = overview;
  if (!estate) return <EmptyState title="No estate linked to this account" description="Open your security settings to review your account." action={<Link className="text-accent underline" href="/dashboard/settings">Open settings</Link>} />;
  const firstName = overview.user.preferred_name || overview.user.full_name.split(" ")[0];
  const shortcuts = [
    { label: "Digital Vault", href: "/dashboard/vault", icon: Vault, value: metrics.totalAssets, detail: "assets" },
    { label: "Beneficiaries", href: "/dashboard/beneficiaries", icon: Users, value: metrics.totalBeneficiaries, detail: "people" },
    { label: "Trusted Verifiers", href: "/dashboard/verifiers", icon: UserCheck, value: metrics.acceptedVerifiers, detail: "accepted" },
    { label: "Safety Check-ins", href: "/dashboard/checkins", icon: Clock, value: formatRelativeDays(checkinSettings?.next_checkin_due_at), detail: "next check-in" },
  ];
  const pending = [...overview.pendingActions].sort((left, right) => Number(right.severity === "critical") - Number(left.severity === "critical"));

  return (
    <div className="mx-auto max-w-[90rem] space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3 py-3 sm:py-5">
        <div className="min-w-0">
          <p className="mb-2 break-words text-sm font-medium text-ink-muted">{estate.name}</p>
          <h1 className="break-words font-serif text-[clamp(2.25rem,4.5vw,4.2rem)] leading-none tracking-[-.045em]">Welcome back, {firstName}</h1>
        </div>
        <Link href="/dashboard/vault/new" className={buttonVariants({ variant: "outline" })}><Plus aria-hidden className="size-4" /> Add asset</Link>
      </header>
      {failed && <Callout tone="warning" role="status">The estate could not refresh. Your last loaded status is shown below.</Callout>}
      <EstateStatusRail className="border-accent/40 bg-gradient-to-br from-accent-soft to-surface sm:p-6 [&>ol]:grid-cols-2 md:[&>ol]:grid-cols-6"
        status={estate.status}
        dueAt={checkinSettings?.next_checkin_due_at}
        graceEndsAt={checkinSettings?.grace_expires_at}
        waitingEndsAt={overview.releaseWaitingUntil}
        now={now}
        action={<Button type="button" id="check-in" className="scroll-mt-24" loading={checkingIn} onClick={confirmCheckin}>I’m OK, check in</Button>}
      />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <CheckInRing dueAt={checkinSettings?.next_checkin_due_at} intervalDays={checkinSettings?.interval_days}
          graceEndsAt={checkinSettings?.grace_expires_at} status={checkinSettings?.status} now={now} />
        <ReadinessScore report={overview.readiness} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Section aria-labelledby="attention" className="rounded-xl border border-line bg-surface px-4 sm:px-5">
          <h2 className="font-serif text-2xl font-semibold" id="attention">Needs your attention</h2>
          {pending.length ? (
            <ul className="divide-y divide-line">
              {pending.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="flex min-h-11 items-center gap-2 text-sm font-medium text-accent hover:underline">
                    <Bell aria-hidden className="size-4 shrink-0 text-brass" />
                    {item.id === "mfa" ? "Set up two-step sign-in" :
                      item.id === "overdue-checkin" ? "Review your overdue check-in" :
                      item.id === "active-request" ? "Review the active access request" :
                      item.id === "verifiers" ? "Invite more trusted verifiers" : item.title}
                    <ArrowUpRight aria-hidden className="ml-auto size-4 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-muted">You’re up to date.</p>}
        </Section>

        <Section aria-labelledby="vault-summary" className="rounded-xl border border-line bg-surface px-4 sm:px-5">
          <h2 className="font-serif text-2xl font-semibold" id="vault-summary">Vault summary</h2>
          <div className="space-y-2 text-sm text-ink-muted">
            <p className="tabular-nums">{metrics.totalEncryptedFiles} encrypted files · {formatBytes(estate.storage_used_bytes)} of {formatBytes(estate.storage_quota_bytes)} used</p>
            <Progress aria-label="Vault storage used" value={estate.storage_used_bytes} max={estate.storage_quota_bytes || 1} />
          </div>
          <nav aria-label="Quick access" className="grid gap-2 sm:grid-cols-2">
            {shortcuts.map(({ label, icon: Icon, href, value, detail }) => (
              <Link key={href} href={href} className="space-y-1 rounded-lg border border-line bg-surface-muted p-3 transition-colors hover:border-accent">
                <span className="flex items-center gap-2 text-sm font-medium"><Icon aria-hidden className="size-4 shrink-0 text-accent" />{label}</span>
                <span className="block font-serif text-xl font-semibold tabular-nums">{value}</span>
                <span className="block text-xs text-ink-muted">{detail}</span>
              </Link>
            ))}
          </nav>
        </Section>
      </div>

      <Section aria-labelledby="recent-activity">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-2xl font-semibold" id="recent-activity">Recent activity</h2>
          <Link href="/dashboard/activity" className="text-sm font-medium text-accent hover:underline">View all activity</Link>
        </div>
        {overview.recentActivity.length ? (
          <ul className="divide-y divide-line">
            {overview.recentActivity.slice(0, 5).map((log) => <li key={log.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <StatusPill tone={log.status === "success" ? "emerald" : "rose"}>{log.status}</StatusPill>
              <span>{log.action.replace(/[_.]/g, " ")}</span>
              <RelativeTime date={log.created_at} now={now} className="sm:ml-auto" />
            </li>)}
          </ul>
        ) : <p className="text-sm text-ink-muted">No activity recorded yet.</p>}
      </Section>
    </div>
  );
}
