"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, Clock, Plus, UserCheck, Users, Vault } from "lucide-react";
import { CheckInRing } from "@/components/estate/check-in-ring";
import { EstateStatusRail } from "@/components/estate/estate-status-rail";
import { ReadinessScore } from "@/components/estate/readiness-score";
import { useToast } from "@/components/providers/toast-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { EasySetupWizard } from "@/components/accessibility/easy-setup-wizard";
import { PageHeader } from "@/components/ui/page-header";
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
    <div className="space-y-6">
      <PageHeader heading={`Welcome back, ${firstName}`} description={estate.name} />
      <EasySetupWizard />
      {failed && <Callout tone="warning" role="status">The estate could not refresh. Your last loaded status is shown below.</Callout>}
      <EstateStatusRail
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

      <Section aria-labelledby="attention">
        <h2 className="font-sans text-2xl font-semibold" id="attention">Needs your attention</h2>
        {pending.length ? (
          <ul className="divide-y divide-line">
            {pending.map((item) => (
              <li key={item.id}>
                <Link href={item.href} className="flex min-h-11 items-center gap-2 text-sm text-accent hover:underline">
                  <Bell aria-hidden className="size-4 shrink-0 text-brass" />
                  {item.id === "mfa" ? "Set up two-step sign-in" :
                    item.id === "overdue-checkin" ? "Review your overdue check-in" :
                    item.id === "active-request" ? "Review the active access request" :
                    item.id === "verifiers" ? "Invite more trusted verifiers" : item.title}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-ink-muted">You’re up to date.</p>}
      </Section>

      <Section aria-labelledby="vault-summary">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-sans text-2xl font-semibold" id="vault-summary">Vault summary</h2>
          <Link href="/dashboard/vault/new" className={buttonVariants()}><Plus aria-hidden className="size-4" /> Add asset</Link>
        </div>
        <div className="space-y-2 text-sm text-ink-muted">
          <p className="tabular-nums">{metrics.totalEncryptedFiles} encrypted files · {formatBytes(estate.storage_used_bytes)} of {formatBytes(estate.storage_quota_bytes)} used</p>
          <Progress aria-label="Vault storage used" value={estate.storage_used_bytes} max={estate.storage_quota_bytes || 1} />
        </div>
        <nav aria-label="Quick access" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {shortcuts.map(({ label, icon: Icon, href, value, detail }) => (
            <Link key={href} href={href} className="space-y-2 rounded-lg border border-line bg-surface p-3 hover:border-accent">
              <span className="flex items-center gap-2 text-sm font-medium"><Icon aria-hidden className="size-4 shrink-0 text-accent" />{label}</span>
              <span className="block font-sans text-xl font-semibold tabular-nums">{value}</span>
              <span className="block text-xs text-ink-muted">{detail}</span>
            </Link>
          ))}
        </nav>
      </Section>

      <Section aria-labelledby="recent-activity">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-sans text-2xl font-semibold" id="recent-activity">Recent activity</h2>
          <Link href="/dashboard/activity" className={buttonVariants({ variant: "outline" })}>
            View all activity <ArrowRight aria-hidden className="size-4" />
          </Link>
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
