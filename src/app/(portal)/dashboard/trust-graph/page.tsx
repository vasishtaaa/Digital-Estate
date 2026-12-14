"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  ShieldCheck,
} from "lucide-react";
import { TrustGraphCanvas } from "@/components/trust-graph/trust-graph-canvas";
import { Badge, Card, Skeleton } from "@/components/ui/primitives";
import type { TrustGraphData } from "@/lib/services/trust-graph";
import type {
  PlanHealth,
  PlanSimulationData,
} from "@/lib/services/plan-intelligence";

interface IntelligenceResponse {
  planHealth: PlanHealth;
  simulation: PlanSimulationData;
}

const PERMISSION_LABELS: Record<string, string> = {
  view: "View only",
  download: "Download only",
  view_and_download: "View and download",
};

function formatSimulationTime(timestamp: number | null): string {
  if (timestamp === null || !Number.isFinite(timestamp)) return "time not configured";
  return `${new Date(timestamp).toISOString().replace("T", " ").slice(0, 16)} UTC`;
}

function EmergencySimulator({ data }: { data: PlanSimulationData }) {
  const eligibleBeneficiaries = data.beneficiaries.filter(
    (beneficiary) => beneficiary.status === "accepted" && beneficiary.hasAccount
  );
  const [beneficiaryId, setBeneficiaryId] = useState(
    eligibleBeneficiaries[0]?.id ?? data.beneficiaries[0]?.id ?? ""
  );
  const beneficiary = data.beneficiaries.find((item) => item.id === beneficiaryId);
  const approvalsMeetThreshold =
    data.acceptedVerifierCount >= data.requiredApprovals;
  const independentGroupsMeetThreshold =
    data.requiredApprovals < 2 || data.acceptedVerifierGroups.length >= 2;
  const quorumCanBeMet =
    approvalsMeetThreshold && independentGroupsMeetThreshold;
  const canRequest = Boolean(
    beneficiary &&
    beneficiary.status === "accepted" &&
    beneficiary.hasAccount &&
    beneficiary.assignedAssets.length > 0
  );
  const canReceive = canRequest && quorumCanBeMet;
  const checkinDueAt = data.nextCheckinDueAt
    ? Date.parse(data.nextCheckinDueAt)
    : Number.NaN;
  const graceExpiresAt = Number.isFinite(checkinDueAt)
    ? checkinDueAt + data.gracePeriodDays * 86_400_000
    : null;
  const releaseAt =
    graceExpiresAt === null
      ? null
      : graceExpiresAt + data.waitingPeriodHours * 3_600_000;

  return (
    <Card className="space-y-5">
      <div className="flex items-start gap-3">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-[var(--accent-hover)]" />
        <div>
          <h2 className="text-lg font-semibold">Emergency Simulator</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Read-only what-if. Choose a beneficiary to see the sequence and the
            exact assets and permission levels that could be granted.
          </p>
        </div>
      </div>

      <div className="max-w-xl space-y-2">
        <label
          htmlFor="simulation-beneficiary"
          className="text-sm font-medium"
        >
          Simulate an emergency for
        </label>
        <select
          id="simulation-beneficiary"
          value={beneficiaryId}
          onChange={(event) => setBeneficiaryId(event.target.value)}
          className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)]"
        >
          {data.beneficiaries.length === 0 && (
            <option value="">No beneficiaries listed</option>
          )}
          {data.beneficiaries.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </div>

      <ol className="space-y-3">
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">1. Normal operation <span className="font-normal text-[var(--text-secondary)]">— now</span></p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Only the owner accesses the encrypted vault. No beneficiary grants exist.
          </p>
        </li>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">2. Check-in missed <span className="font-normal text-[var(--text-secondary)]">— {formatSimulationTime(checkinDueAt)}</span></p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            A {data.gracePeriodDays}-day grace period starts. No files are unlocked or released.
          </p>
        </li>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">3. Grace period expires <span className="font-normal text-[var(--text-secondary)]">— {formatSimulationTime(graceExpiresAt)}</span></p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            The estate moves to verification required and trusted verifiers are alerted.
            Vault files remain encrypted.
          </p>
        </li>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">4. Beneficiary submits a request <span className="font-normal text-[var(--text-secondary)]">— immediately after grace expires in this projection</span></p>
          {beneficiary ? (
            <>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {beneficiary.name}{" "}
                {!beneficiary.hasAccount
                  ? "cannot submit: no linked account."
                  : beneficiary.status !== "accepted"
                    ? `cannot submit while their relationship is ${beneficiary.status}.`
                    : canRequest
                      ? "can request only these assigned assets:"
                      : "has no active asset permissions to request."}
              </p>
              {beneficiary.assignedAssets.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm">
                  {beneficiary.assignedAssets.map((asset) => (
                    <li key={asset.id} className="flex flex-wrap justify-between gap-2">
                      <span>{asset.name}</span>
                      <span className="text-[var(--text-secondary)]">
                        {PERMISSION_LABELS[asset.permission]}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              No beneficiary can submit a request until one is added and accepted.
            </p>
          )}
        </li>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">5. Independent verifier review <span className="font-normal text-[var(--text-secondary)]">— {formatSimulationTime(graceExpiresAt)} if all approvals are immediate; requires {data.requiredApprovals} approval{data.requiredApprovals === 1 ? "" : "s"}</span></p>
          {data.acceptedVerifiers.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm text-[var(--text-secondary)]">
              {data.acceptedVerifiers.map((verifier) => (
                <li key={`${verifier.name}-${verifier.group}`}>
                  {verifier.name} · {verifier.group} group
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              No accepted verifiers are available.
            </p>
          )}
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            {quorumCanBeMet
              ? "Assuming the required independent approvals are granted, the waiting period begins. Rejection, more evidence, or an owner veto prevents release."
              : "The current accepted verifier count or independence groups cannot satisfy quorum, so this scenario cannot proceed to release."}
          </p>
        </li>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">6. Waiting period <span className="font-normal text-[var(--text-secondary)]">— until {formatSimulationTime(releaseAt)}</span></p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            The request remains cancellable by the owner until the waiting period expires.
            No grant is issued early.
          </p>
        </li>
        <li className={`rounded-xl border p-4 ${canReceive ? "border-emerald-500/40 bg-emerald-500/5" : "border-amber-500/40 bg-amber-500/5"}`}>
          <p className="flex items-center gap-2 font-semibold">
            {canReceive ? (
              <CheckCircle2 className="size-4 text-emerald-500" />
            ) : (
              <AlertTriangle className="size-4 text-amber-500" />
            )}
            7. Release outcome <span className="font-normal text-[var(--text-secondary)]">— {formatSimulationTime(releaseAt)}</span>
          </p>
          {canReceive && beneficiary ? (
            <>
              <p className="mt-1 text-sm">
                {beneficiary.name} receives time-limited (30-day) access only to
                the following still-assigned assets:
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {beneficiary.assignedAssets.map((asset) => (
                  <li key={asset.id} className="flex flex-wrap justify-between gap-2">
                    <span>{asset.name}</span>
                    <span className="text-[var(--text-secondary)]">
                      {PERMISSION_LABELS[asset.permission]}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-1 text-sm">
              No access grant is issued in this scenario. The beneficiary needs
              an accepted linked account and active assignments, and the verifier
              quorum must be achievable.
            </p>
          )}
        </li>
      </ol>

      <p className="rounded-lg bg-[var(--surface-muted)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
        Simulation only: this screen makes read-only requests and creates no
        emergency request, approval, grant, notification, or file change.
        Timeline assumes the selected beneficiary submits immediately after
        grace expires and every required verifier approves immediately; actual
        review and owner action can delay or prevent release.
      </p>
    </Card>
  );
}

export default function TrustGraphPage() {
  const [graph, setGraph] = useState<TrustGraphData | null>(null);
  const [intelligence, setIntelligence] = useState<IntelligenceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetch("/api/trust-graph"), fetch("/api/readiness")])
      .then(async ([graphResponse, readinessResponse]) => {
        if (cancelled) return;
        if (!graphResponse.ok) {
          throw new Error("Unable to load trust graph.");
        }
        setGraph((await graphResponse.json()) as TrustGraphData);
        if (readinessResponse.ok) {
          setIntelligence((await readinessResponse.json()) as IntelligenceResponse);
        } else if (readinessResponse.status !== 403) {
          throw new Error("Unable to load plan intelligence.");
        }
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Unable to load plan intelligence.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const graphWithIssues = useMemo(() => {
    if (!graph || !intelligence) return graph;
    const issuesByNode = new Map(
      intelligence.planHealth.conflicts.map((conflict) => [conflict.targetNodeId, conflict])
    );
    return {
      ...graph,
      nodes: graph.nodes.map((node) => {
        const conflict = issuesByNode.get(node.id);
        return conflict
          ? {
              ...node,
              problem: {
                severity: conflict.severity,
                title: conflict.title,
                description: conflict.description,
                href: conflict.href,
              },
            }
          : node;
      }),
    };
  }, [graph, intelligence]);

  if (loading) return <Skeleton className="h-[600px] w-full" />;
  if (error || !graphWithIssues) {
    return (
      <Card>
        <p className="text-sm text-[var(--text-secondary)]">
          {error ?? "Unable to load trust graph."}
        </p>
      </Card>
    );
  }

  const { planHealth, simulation } = intelligence ?? {};
  const scoreTone =
    planHealth && planHealth.score >= 80
      ? "emerald"
      : planHealth && planHealth.score >= 50
        ? "amber"
        : "rose";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Plan Intelligence &amp; Trust Graph
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Find plan conflicts, inspect relationships, and preview an emergency
          release path without changing estate data.
        </p>
      </div>

      {planHealth && (
        <section aria-labelledby="plan-health-heading" className="space-y-4">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="plan-health-heading" className="text-lg font-semibold">
                  Plan Health Score
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  A practical score based on unresolved assignment, account,
                  verifier, and document-freshness conflicts.
                </p>
              </div>
              <Badge tone={scoreTone}>{planHealth.score} / 100</Badge>
            </div>
            <div
              role="progressbar"
              aria-label="Plan Health Score"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={planHealth.score}
              className="h-2 overflow-hidden rounded-full bg-[var(--surface-muted)]"
            >
              <div
                className={`h-full ${scoreTone === "emerald" ? "bg-emerald-500" : scoreTone === "amber" ? "bg-amber-500" : "bg-rose-500"}`}
                style={{ width: `${planHealth.score}%` }}
              />
            </div>
          </Card>

          <Card className="space-y-3">
            <h3 className="flex items-center gap-2 font-semibold">
              {planHealth.conflicts.length === 0 ? (
                <ShieldCheck className="size-4 text-emerald-500" />
              ) : (
                <AlertTriangle className="size-4 text-amber-500" />
              )}
              Conflicts to resolve
            </h3>
            {planHealth.conflicts.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No plan conflicts detected.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {planHealth.conflicts.map((conflict) => (
                  <li key={conflict.id} className="flex flex-wrap items-center gap-3 py-3">
                    <Badge tone={conflict.severity === "critical" ? "rose" : "amber"}>
                      {conflict.severity}
                    </Badge>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{conflict.title}</p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {conflict.description}
                      </p>
                    </div>
                    <span className="text-xs tabular-nums text-[var(--text-secondary)]">
                      −{conflict.penalty} pts
                    </span>
                    <Link
                      href={conflict.href}
                      className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-[var(--accent-hover)] hover:underline"
                    >
                      Fix <ArrowRight className="size-4" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-[var(--text-secondary)]">
              Records older than {planHealth.staleAfterDays} days are flagged for
              review. The score is an organizational indicator, not legal or
              financial advice.
            </p>
          </Card>
        </section>
      )}

      <section aria-label="Interactive trust graph">
        <h2 className="mb-3 text-lg font-semibold">Trust Graph</h2>
        <TrustGraphCanvas graph={graphWithIssues} heightClass="h-[620px]" />
      </section>

      {simulation ? (
        <EmergencySimulator data={simulation} />
      ) : (
        <Card>
          <p className="text-sm text-[var(--text-secondary)]">
            Plan health and emergency simulation are available to the estate owner.
          </p>
        </Card>
      )}
    </div>
  );
}
