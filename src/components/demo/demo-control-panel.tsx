"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { formatDateTime } from "@/lib/utils";

interface DemoState {
  demoEnabled: boolean;
  estate: { id: string; name: string; status: string };
  checkin: { status: string; next_checkin_due_at: string; required_verifier_approvals: number; waiting_period_hours: number };
  requests: Array<{
    id: string;
    reason: string;
    status: string;
    submitted_at: string;
    waiting_period_ends_at: string | null;
  }>;
  assetCount: number;
  accounts: Array<{
    key: string;
    email: string;
    fullName: string;
    roleLabel: string;
    defaultRedirect: string;
  }>;
  currentUserEmail: string | null;
  recentLogs: Array<{
    id: string;
    actor_email: string;
    action: string;
    status: string;
    created_at: string;
  }>;
}

export function DemoControlPanel() {
  const router = useRouter();
  const { toast } = useToast();
  const [data, setData] = useState<DemoState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [probeResult, setProbeResult] = useState<{
    blocked: boolean;
    targetAsset: string;
    attemptedBy: string;
    serverDecision: string;
  } | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/demo")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          setData(await res.json());
        } else {
          const err = await res.json().catch(() => ({}));
          toast({
            kind: "error",
            title: "Demonstration Mode unavailable",
            description: err.error || "Disabled in production.",
          });
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, toast]);

  const runAction = async (
    label: string,
    payload: Record<string, unknown>,
    navigateAfter?: boolean
  ) => {
    setBusyAction(label);
    const res = await fetch("/api/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    setBusyAction(null);

    if (!res.ok) {
      toast({ kind: "error", title: "Simulation failed", description: json.error });
      return;
    }

    if (payload.action === "test_unauthorized_access") {
      setProbeResult(json);
      toast({
        kind: "success",
        title: "Unauthorized attempt blocked",
        description: json.serverDecision,
      });
    } else {
      toast({
        kind: "success",
        title: json.message || "Demo step executed",
        description: json.switchedTo
          ? `Active user: ${json.switchedTo}`
          : undefined,
      });
    }

    if (navigateAfter && json.redirectTo) {
      router.push(json.redirectTo);
      router.refresh();
      return;
    }
    await load();
    router.refresh();
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!data) {
    return (
      <Card>
        <p className="text-sm text-[var(--text-secondary)]">
          Demonstration mode is disabled in this environment.
        </p>
      </Card>
    );
  }

  const approvedRequests = data.requests.filter((r) => r.status === "approved");

  return (
    <div className="space-y-6">
      <Card className="border-amber-500/30 bg-amber-500/5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-amber-400">
              Isolated Evaluation Sandbox · Simulated Operations
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              DigitalEstate Demonstration Control Panel
            </h1>
            <p className="text-sm text-[var(--text-secondary)] max-w-3xl">
              Walk through the entire 17-step encrypted legacy and multi-person
              verification lifecycle using fictional accounts and simulated time
              transitions. Automatically disabled when <code>NODE_ENV=production</code>.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => runAction("reset", { action: "reset" })}
            disabled={busyAction !== null}
          >
            <RefreshCw className={`w-4 h-4 ${busyAction === "reset" ? "animate-spin" : ""}`} />
            Reset Demo Data
          </Button>
        </div>
      </Card>

      {/* Current state summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--border)] rounded-xl bg-[var(--surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]">
        <div className="p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Demo Estate Status
          </p>
          <p className="text-lg font-semibold capitalize">
            {data.estate?.status.replaceAll("_", " ")}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {data.assetCount} encrypted assets seeded
          </p>
        </div>
        <div className="p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Dead Man&apos;s Switch
          </p>
          <p className="text-lg font-semibold capitalize">
            {data.checkin?.status.replaceAll("_", " ")}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Quorum: {data.checkin?.required_verifier_approvals} verifiers
          </p>
        </div>
        <div className="p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Emergency Requests
          </p>
          <p className="text-lg font-semibold tabular-nums">{data.requests.length}</p>
          <p className="text-xs text-[var(--text-secondary)]">
            {approvedRequests.length} waiting for release
          </p>
        </div>
        <div className="p-4 space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
            Active Session
          </p>
          <p className="text-sm font-semibold truncate">
            {data.currentUserEmail || "Not signed in"}
          </p>
          <p className="text-xs text-emerald-500">Demo password: DemoVault!2026</p>
        </div>
      </div>

      {/* Step 1: Switch Fictional User Accounts */}
      <Card className="space-y-4">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-500" />
            1. Switch Fictional Evaluation Personas
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Securely switches your session only between isolated demo accounts (never real user accounts).
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.accounts.map((acc) => {
            const isCurrent = data.currentUserEmail === acc.email;
            return (
              <div
                key={acc.key}
                className={`rounded-lg border p-3.5 flex flex-col justify-between gap-3 ${
                  isCurrent
                    ? "border-emerald-500/50 bg-emerald-500/10"
                    : "border-[var(--border)] bg-[var(--surface-muted)]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-400">
                      {acc.roleLabel}
                    </span>
                    {isCurrent && <Badge tone="emerald">Active</Badge>}
                  </div>
                  <p className="text-sm font-medium mt-1">{acc.fullName}</p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {acc.email}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={isCurrent ? "outline" : "secondary"}
                    className="flex-1"
                    disabled={busyAction !== null}
                    onClick={() =>
                      runAction(
                        `switch-${acc.key}`,
                        { action: "switch_user", accountKey: acc.key },
                        true
                      )
                    }
                  >
                    Enter Portal <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Step 2: Simulate Time & Security Workflows */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" />
            2. Simulate Check-in &amp; Verification Triggers
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Demonstrates that missed check-ins NEVER automatically release documents; they
            only initiate multi-person verification.
          </p>
          <div className="space-y-2.5">
            <Button
              variant="secondary"
              className="w-full justify-between"
              disabled={busyAction !== null}
              onClick={() =>
                runAction("missed", { action: "simulate_missed_checkin" })
              }
            >
              <span>[SIMULATED] Trigger Missed Safety Check-in</span>
              <Badge tone="amber">Grace Period</Badge>
            </Button>
            <Button
              variant="secondary"
              className="w-full justify-between"
              disabled={busyAction !== null}
              onClick={() =>
                runAction("grace", { action: "simulate_grace_expired" })
              }
            >
              <span>[SIMULATED] Expire Grace Period &amp; Alert Verifiers</span>
              <Badge tone="rose">Verification Required</Badge>
            </Button>

            {approvedRequests.map((req) => (
              <Button
                key={req.id}
                variant="primary"
                className="w-full justify-between"
                disabled={busyAction !== null}
                onClick={() =>
                  runAction(`release-${req.id}`, {
                    action: "simulate_waiting_period_release",
                    requestId: req.id,
                  })
                }
              >
                <span>[SIMULATED] Complete Waiting Period &amp; Release Assets</span>
                <CheckCircle2 className="w-4 h-4" />
              </Button>
            ))}
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            3. Test Server-Side Unauthorized Access Blocking
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Simulates Beneficiary 2 (Claire Bennett) attempting to download Beneficiary
            1&apos;s (Marcus Vance) Horizon Life Insurance Policy file directly by file ID.
          </p>
          <Button
            variant="danger"
            className="w-full"
            disabled={busyAction !== null}
            onClick={() =>
              runAction("probe", { action: "test_unauthorized_access" })
            }
          >
            <AlertTriangle className="w-4 h-4" />
            Run Unauthorized Cross-Beneficiary Download Probe
          </Button>
          {probeResult && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs space-y-1">
              <p className="font-semibold text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Server Access Control Decision: {probeResult.blocked ? "BLOCKED (403)" : "ALLOWED"}
              </p>
              <p className="text-[var(--text-secondary)]">
                Attempted by: {probeResult.attemptedBy}
              </p>
              <p className="text-[var(--text-secondary)]">
                Target Asset: {probeResult.targetAsset}
              </p>
              <p className="text-[var(--text-primary)]">{probeResult.serverDecision}</p>
            </div>
          )}
        </Card>
      </div>

      {/* Audit log preview */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-500" />
            Recent Demo Audit Trail
          </h2>
          <span className="text-xs text-[var(--text-secondary)]">Append-only log</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
                <th className="py-2 pr-4">Action</th>
                <th className="py-2 pr-4">Actor</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {data.recentLogs.slice(0, 10).map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-4 font-mono text-[var(--text-primary)]">
                    {log.action}
                  </td>
                  <td className="py-2 pr-4 text-[var(--text-secondary)]">
                    {log.actor_email}
                  </td>
                  <td className="py-2 pr-4">
                    <Badge tone={log.status === "success" ? "emerald" : "rose"}>
                      {log.status}
                    </Badge>
                  </td>
                  <td className="py-2 text-[var(--text-secondary)]">
                    {formatDateTime(log.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
