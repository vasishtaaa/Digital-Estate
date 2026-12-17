"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, CheckCircle2, ChevronRight, Clock, FileText, FolderOpen, House, Landmark, Plus, ShieldCheck, UserCheck, Users, Vault } from "lucide-react";
import { SafetySummary } from "./safety-summary";
import s from "./overview.module.css";
import type { DashboardPreview } from "@/lib/services/dashboard-preview";
import { EstateStatusRail } from "@/components/estate/estate-status-rail";
import { ReadinessScore } from "@/components/estate/readiness-score";
import { useToast } from "@/components/providers/toast-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { EasySetupWizard } from "@/components/accessibility/easy-setup-wizard";
import { Progress } from "@/components/ui/progress";
import { RelativeTime } from "@/components/ui/relative-time";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { formatBytes } from "@/lib/utils";
import type { ReadinessReport } from "@/lib/services/readiness";
import type { AuditLogEntry, CheckinSettings, Estate } from "@/types/database";

interface Overview {
  user: { full_name: string; preferred_name: string | null };
  estate: Pick<Estate, "id" | "name" | "status" | "storage_used_bytes" | "storage_quota_bytes"> | null;
  metrics: { totalAssets: number; totalEncryptedFiles: number; totalBeneficiaries: number; acceptedVerifiers: number };
  preview: DashboardPreview;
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

  useEffect(() => {
    // Refresh the overview when returning to a dashboard left open in another tab.
    function refresh() {
      if (!document.hidden) setReload(value => value + 1);
    }
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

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
  const { people, records } = overview.preview;
  const featured = records.find(record => record.recipient);
  const shortcuts = [
    { label: "Digital Vault", href: "/dashboard/vault", icon: Vault, value: metrics.totalAssets, detail: metrics.totalAssets === 1 ? "asset" : "assets" },
    { label: "Beneficiaries", href: "/dashboard/beneficiaries", icon: Users, value: metrics.totalBeneficiaries, detail: metrics.totalBeneficiaries === 1 ? "person" : "people" },
    { label: "Trusted Verifiers", href: "/dashboard/verifiers", icon: UserCheck, value: metrics.acceptedVerifiers, detail: "accepted" },
    { label: "Safety Check-ins", href: "/dashboard/checkins", icon: Clock, value: checkinSettings?.status === "paused" ? "Paused" : checkinSettings ? `Every ${checkinSettings.interval_days} days` : "Set schedule", detail: "" },
  ];
  const pending = [...overview.pendingActions].sort((left, right) => Number(right.severity === "critical") - Number(left.severity === "critical"));

  return (
    <div className={s.dashboard}>
      <div className={s.heading}>
        <div>
          <p>{estate.name}</p>
          <h1>Welcome back, {firstName}</h1>
        </div>
        <Link href="/dashboard/vault" className={buttonVariants({ variant: "outline" })}>
          <FolderOpen size={17} aria-hidden /> Open vault
        </Link>
      </div>
      {failed && <Callout tone="warning" role="status">The estate could not refresh. Your last loaded status is shown below.</Callout>}
      <div className={s.spread}>
        <SafetySummary status={estate.status} settings={checkinSettings} waiting={overview.releaseWaitingUntil} now={now}
          hasRequest={pending.some(item => item.id === "active-request")}
          action={<Button type="button" loading={checkingIn} onClick={confirmCheckin}><CheckCircle2 size={17} aria-hidden /> I’m OK, check in</Button>} />
        <section className={s.people} aria-labelledby="people-heading">
          <div className={s.title}>
            <h2 id="people-heading">Your people</h2>
            <Link href="/dashboard/beneficiaries">Manage <ChevronRight size={16} aria-hidden /></Link>
          </div>
          {people.length ? <ul>
            {people.map(person => (
              <li key={person.id}>
                <span className={s.avatar} aria-hidden>{person.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("")}</span>
                <div><strong>{person.name}</strong><small>{[person.relationship, person.status === "invited" ? "Invited" : ""].filter(Boolean).join(" · ")}</small></div>
                <span>{person.count} {person.count === 1 ? "asset" : "assets"}</span>
              </li>
            ))}
          </ul> : <p>Choose who should receive a record. You can invite someone before assigning any files.</p>}
        </section>
        <section className={s.records} aria-labelledby="records-heading">
          <div className={s.title}>
            <h2 id="records-heading">Your documents</h2>
            <Link href="/dashboard/vault/new"><Plus size={17} aria-hidden /> Add asset</Link>
          </div>
          {records.length ? <ul>
            {records.map(record => {
              const Icon = record.category === "property_document" ? House : record.category === "bank_account" ? Landmark :
                record.category === "insurance_policy" ? ShieldCheck : FileText;
              return <li key={record.id}>
                <Link href={`/dashboard/vault/${record.id}`}>
                  <Icon size={21} strokeWidth={1.5} aria-hidden />
                  <div><strong>{record.name}</strong><small>{record.recipient
                    ? `Assigned to ${record.recipient}${record.count > 1 ? " + " + (record.count - 1) + " more" : ""}`
                    : "No recipient assigned"}</small></div>
                  <ChevronRight size={17} aria-hidden />
                </Link>
              </li>;
            })}
          </ul> : <p>Start with one record someone might need, like an insurance policy or a property deed.</p>}
          {metrics.totalAssets > records.length && <Link className={s.more} href="/dashboard/vault">View all {metrics.totalAssets} assets <ArrowRight size={16} aria-hidden /></Link>}
        </section>
        <section className={s.album} aria-labelledby="story-heading">
          <h2 id="story-heading">{featured ? `What’s set aside for ${featured.recipient?.split(" ")[0]}?` : "What would you want them to know?"}</h2>
          <p>{featured ? `Review who is assigned to “${featured.name}” and what they can do with it.` : "Leave a personal message with the guidance you’d want someone to have."}</p>
          <Link className={s.more} href={featured ? `/dashboard/vault/${featured.id}` : "/dashboard/legacy-messages"}>
            {featured ? "Review assignment" : "Legacy messages"} <ArrowRight size={16} aria-hidden />
          </Link>
        </section>
      </div>
      <EasySetupWizard />
      <details className={s.stages}>
        <summary>How access is released</summary>
        <EstateStatusRail status={estate.status} dueAt={checkinSettings?.next_checkin_due_at}
          graceEndsAt={checkinSettings?.grace_expires_at} waitingEndsAt={overview.releaseWaitingUntil} now={now} />
      </details>
      <div className={s.secondary}>
        <div>
          <Section aria-labelledby="attention">
            <h2 id="attention">Needs your attention</h2>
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
            <h2 id="vault-summary">Vault summary</h2>
            <div className="space-y-2 text-sm text-ink-muted">
              <p className="tabular-nums">{metrics.totalEncryptedFiles} encrypted files · {formatBytes(estate.storage_used_bytes)} of {formatBytes(estate.storage_quota_bytes)} used</p>
              <Progress aria-label="Vault storage used" value={estate.storage_used_bytes} max={estate.storage_quota_bytes || 1} />
            </div>
            <nav aria-label="Quick access" className={s.shortcuts}>
              {shortcuts.map(({ label, icon: Icon, href, value, detail }) => (
                <Link key={href} href={href} className={s.shortcut}>
                  <span className="flex items-center gap-2 text-sm font-medium"><Icon aria-hidden className="size-4 shrink-0 text-accent" />{label}</span>
                  <span className="text-sm text-ink-muted tabular-nums">{value} {detail}</span>
                </Link>
              ))}
            </nav>
          </Section>
        </div>
        <ReadinessScore report={overview.readiness} />
      </div>

      <Section aria-labelledby="recent-activity">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-activity">Recent activity</h2>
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
