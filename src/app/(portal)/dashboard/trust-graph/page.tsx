"use client";

import s from "../safety.module.css";

import React, { useEffect, useMemo, useState } from "react";
import { Select, SelectTrigger, SelectValue, SelectItem, SelectContent } from "@/components/ui/select";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  ShieldCheck,
} from "lucide-react";
import { TrustGraphCanvas } from "@/components/trust-graph/trust-graph-canvas";
import GraphLoading from "./loading";
import { Badge, Card } from "@/components/ui/primitives";
import type { TrustGraphData } from "@/lib/services/trust-graph";
import type {
  PlanHealth,
  PlanSimulationData,
} from "@/lib/services/plan-intelligence";
import { useAccessibility } from "@/components/providers/accessibility-provider";

interface IntelligenceResponse {
  planHealth: PlanHealth;
  simulation: PlanSimulationData;
}

function formatSimulationTime(timestamp: number | null, unavailable: string): string {
  if (timestamp === null || !Number.isFinite(timestamp)) return unavailable;
  return `${new Date(timestamp).toISOString().replace("T", " ").slice(0, 16)} UTC`;
}

function EmergencySimulator({ data }: { data: PlanSimulationData }) {
  const { t } = useAccessibility();
  useEffect(() => {
    if (window.location.hash === "#simulation") document.getElementById("simulation")?.scrollIntoView();
  }, []);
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
    <Card id="simulation" className={s.simulation + " space-y-5"}>
      <div className="flex items-start gap-3">
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-[var(--accent-hover)]" />
        <div>
          <h2 className="text-lg font-semibold">{t("emergencySimulator")}</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t("emergencySimulatorDescription")}
          </p>
        </div>
      </div>

      <div className="max-w-xl space-y-2">
        <label
          htmlFor="simulation-beneficiary"
          className="text-sm font-medium"
        >
          {t("simulateEmergencyFor")}
        </label>
        <Select value={beneficiaryId} onValueChange={setBeneficiaryId} disabled={!data.beneficiaries.length}>
          <SelectTrigger id="simulation-beneficiary"><SelectValue placeholder={t("noBeneficiariesListed")} /></SelectTrigger>
          <SelectContent className="de-glass max-w-[calc(100vw-2rem)]">
            {data.beneficiaries.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <ol className={s.steps}>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">1. {t("normalOperation")} <span className="font-normal text-[var(--text-secondary)]">— {t("now")}</span></p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t("normalOperationDescription")}
          </p>
        </li>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">2. {t("checkinMissed")} <span className="font-normal text-[var(--text-secondary)]">— {formatSimulationTime(checkinDueAt, t("timeNotConfigured"))}</span></p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t("gracePeriodStarts")} {data.gracePeriodDays} {t("dayGracePeriod")} {t("noFilesUnlocked")}
          </p>
        </li>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">3. {t("gracePeriodExpires")} <span className="font-normal text-[var(--text-secondary)]">— {formatSimulationTime(graceExpiresAt, t("timeNotConfigured"))}</span></p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t("estateRequiresVerification")} {t("vaultFilesRemainEncrypted")}
          </p>
        </li>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">4. {t("beneficiarySubmitsRequest")} <span className="font-normal text-[var(--text-secondary)]">— {t("immediatelyAfterGraceProjection")}</span></p>
          {beneficiary ? (
            <>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                {beneficiary.name}{" "}
                {!beneficiary.hasAccount
                  ? t("cannotSubmitNoAccount")
                  : beneficiary.status !== "accepted"
                    ? `${t("cannotSubmitRelationship")} ${beneficiary.status}.`
                    : canRequest
                      ? t("canRequestAssignedAssets")
                      : t("noActiveAssetPermissions")}
              </p>
              {beneficiary.assignedAssets.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm">
                  {beneficiary.assignedAssets.map((asset) => (
                    <li key={asset.id} className="flex flex-wrap justify-between gap-2">
                      <span>{asset.name}</span>
                      <span className="text-[var(--text-secondary)]">
                        {t(asset.permission === "view" ? "viewOnly" : asset.permission === "download" ? "permissionDownload" : "permissionViewAndDownload")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {t("noBeneficiaryCanSubmit")}
            </p>
          )}
        </li>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">5. {t("independentVerifierReview")} <span className="font-normal text-[var(--text-secondary)]">— {formatSimulationTime(graceExpiresAt, t("timeNotConfigured"))} {t("immediateApprovalsRequire")} {data.requiredApprovals} {t("approvals")}</span></p>
          {data.acceptedVerifiers.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm text-[var(--text-secondary)]">
              {data.acceptedVerifiers.map((verifier) => (
                <li key={`${verifier.name}-${verifier.group}`}>
                  {verifier.name} · {verifier.group} {t("group")}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {t("noAcceptedVerifiers")}
            </p>
          )}
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            {quorumCanBeMet
              ? t("approvalsBeginWaitingPeriod")
              : t("quorumCannotBeMet")}
          </p>
        </li>
        <li className="rounded-xl border border-[var(--border)] p-4">
          <p className="font-semibold">6. {t("waitingPeriod")} <span className="font-normal text-[var(--text-secondary)]">— {t("until")} {formatSimulationTime(releaseAt, t("timeNotConfigured"))}</span></p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t("requestCancellableUntilWaitEnds")}
          </p>
        </li>
        <li className={`rounded-xl border p-4 ${canReceive ? "border-emerald-500/40 bg-emerald-500/5" : "border-amber-500/40 bg-amber-500/5"}`}>
          <p className="flex items-center gap-2 font-semibold">
            {canReceive ? (
              <CheckCircle2 className="size-4 text-emerald-500" />
            ) : (
              <AlertTriangle className="size-4 text-amber-500" />
            )}
            7. {t("releaseOutcome")} <span className="font-normal text-[var(--text-secondary)]">— {formatSimulationTime(releaseAt, t("timeNotConfigured"))}</span>
          </p>
          {canReceive && beneficiary ? (
            <>
              <p className="mt-1 text-sm">
                {beneficiary.name} {t("receivesLimitedAccess")}
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {beneficiary.assignedAssets.map((asset) => (
                  <li key={asset.id} className="flex flex-wrap justify-between gap-2">
                    <span>{asset.name}</span>
                    <span className="text-[var(--text-secondary)]">
                      {t(asset.permission === "view" ? "viewOnly" : asset.permission === "download" ? "permissionDownload" : "permissionViewAndDownload")}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-1 text-sm">
              {t("noAccessGrantScenario")}
            </p>
          )}
        </li>
      </ol>

      <p className="rounded-lg bg-[var(--surface-muted)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
        {t("simulationDisclaimer")}
      </p>
    </Card>
  );
}

export default function TrustGraphPage() {
  const { t } = useAccessibility();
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
          throw new Error(t("trustGraphLoadFailed"));
        }
        setGraph((await graphResponse.json()) as TrustGraphData);
        if (readinessResponse.ok) {
          setIntelligence((await readinessResponse.json()) as IntelligenceResponse);
        } else if (readinessResponse.status !== 403) {
          throw new Error(t("planIntelligenceLoadFailed"));
        }
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : t("planIntelligenceLoadFailed"));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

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

  if (loading) return <GraphLoading />;
  if (error || !graphWithIssues) {
    return (
      <Card>
        <p className="text-sm text-[var(--text-secondary)]">
          {error ?? t("trustGraphLoadFailed")}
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
    <div className={s.page}>
      <header className={s.heading}>
        <div><p>{t("trustGraph")}</p><h1>{t("planIntelligenceTrustGraph")}</h1>
          <div className="text-ink-muted">{t("planIntelligenceDescription")}</div>
        </div>
        {simulation && <a href="#simulation">{t("emergencySimulator")} <ArrowRight size={16} aria-hidden /></a>}
      </header>
      <section aria-label={t("interactiveTrustGraph")}>
        <TrustGraphCanvas graph={graphWithIssues} heightClass={s.map} showMiniMap={false} />
      </section>
      {planHealth && (
        <section aria-labelledby="plan-health-heading" className={s.health}>
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="plan-health-heading" className="text-lg font-semibold">
                  {t("planHealthScore")}
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {t("planHealthDescription")}
                </p>
              </div>
              <p className={s.score}>{planHealth.score} <small>/ 100</small></p>
            </div>
            <div
              role="progressbar"
              aria-label={t("planHealthScore")}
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
              {t("conflictsToResolve")}
            </h3>
            {planHealth.conflicts.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                {t("noPlanConflicts")}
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
                      {t("fix")} <ArrowRight className="size-4" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-[var(--text-secondary)]">
              {t("recordsOlderThan")} {planHealth.staleAfterDays} {t("daysFlaggedForReview")}
            </p>
          </Card>
        </section>
      )}



      {simulation ? (
        <EmergencySimulator data={simulation} />
      ) : (
        <Card>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("ownerPlanHealthAvailable")}
          </p>
        </Card>
      )}
    </div>
  );
}
