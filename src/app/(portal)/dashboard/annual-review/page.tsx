"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock3 } from "lucide-react";
import { Badge, Button, Card, Skeleton } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";
import { useAccessibility } from "@/components/providers/accessibility-provider";

interface AnnualReviewData {
  estate: { id: string; name: string };
  reviewedAt: string;
  nextReviewDueAt: string;
  due: boolean;
  staleAssets: Array<{ id: string; name: string; updated_at: string }>;
  unansweredInvites: Array<{ id: string; name: string; invitedAt: string; daysWaiting: number }>;
  unresponsiveVotes: Array<{
    requestId: string;
    submittedAt: string;
    status: string;
    verifiers: Array<{ id: string; name: string }>;
  }>;
  invitationResponseWindowDays: number;
  verifierResponseWindowHours: number;
}

export default function AnnualReviewPage() {
  const { t } = useAccessibility();
  const [report, setReport] = useState<AnnualReviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    const response = await fetch("/api/annual-review");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? t("annualReportLoadFailed"));
    return data as AnnualReviewData;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setReport(await fetchReport());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("annualReportLoadFailed"));
    } finally {
      setLoading(false);
    }
  }, [fetchReport]);

  useEffect(() => {
    let cancelled = false;
    fetchReport()
      .then((data) => {
        if (!cancelled) setReport(data);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load annual report.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchReport]);

  const markReviewed = async () => {
    if (!report) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/annual-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estateId: report.estate.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? t("reviewRecordFailed"));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("reviewRecordFailed"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Skeleton className="h-[500px] w-full" />;
  if (error && !report) {
    return (
      <div role="alert">
        <Card className="space-y-3">
          <p className="text-sm text-rose-500">{error}</p>
          <Button variant="secondary" onClick={() => void load()}>{t("tryAgain")}</Button>
        </Card>
      </div>
    );
  }
  if (!report) return null;

  const totalFindings =
    report.staleAssets.length +
    report.unansweredInvites.length +
    report.unresponsiveVotes.reduce((sum, item) => sum + item.verifiers.length, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("annualPlanHealthReport")}</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {t("yearlyReviewFor")} {report.estate.name}: {t("staleRecordsVerifierRisks")}
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
      <Card className="flex flex-wrap items-center gap-4">
        {report.due ? (
          <AlertTriangle className="size-5 text-amber-500" />
        ) : (
          <CheckCircle2 className="size-5 text-emerald-500" />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{report.due ? t("annualReviewDue") : t("reviewUpToDate")}</p>
          <p className="text-sm text-[var(--text-secondary)]">
            {t("lastReviewed")} {formatDateTime(report.reviewedAt)} · {t("nextDue")} {formatDateTime(report.nextReviewDueAt)}
          </p>
        </div>
        <Badge tone={totalFindings > 0 ? "amber" : "emerald"}>
          {totalFindings} {t("findings")}
        </Badge>
        <Button type="button" disabled={saving} onClick={() => void markReviewed()}>
          {saving ? t("recording") : t("markReviewComplete")}
        </Button>
      </Card>

      <Card className="space-y-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Clock3 className="size-4 text-amber-500" />
          {t("staleVaultRecords")}
        </h2>
        {report.staleAssets.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{t("noStaleAssetRecords")}</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {report.staleAssets.map((asset) => (
              <li key={asset.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <Link href={`/dashboard/vault/${asset.id}`} className="font-medium text-[var(--accent-hover)] hover:underline">
                  {asset.name}
                </Link>
                <span className="text-xs text-[var(--text-secondary)]">{t("updated")} {formatDateTime(asset.updated_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">{t("verifierInvitationsNoResponse")}</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          {t("invitesOlderThan")} {report.invitationResponseWindowDays} {t("daysIncluded")}
        </p>
        {report.unansweredInvites.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{t("noUnansweredInvites")}</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {report.unansweredInvites.map((verifier) => (
              <li key={verifier.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>{verifier.name}</span>
                <span className="text-[var(--text-secondary)]">{verifier.daysWaiting} {t("daysWaiting")}</span>
              </li>
            ))}
          </ul>
        )}
        <Link href="/dashboard/verifiers" className="inline-flex min-h-11 items-center text-sm text-[var(--accent-hover)] hover:underline">
          {t("reviewVerifierAppointments")}
        </Link>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">{t("openCasesAwaitingVotes")}</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          {t("verifiersNoVoteAfter")} {report.verifierResponseWindowHours} {t("hoursAreListed")}
        </p>
        {report.unresponsiveVotes.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">{t("noUnresponsiveVotes")}</p>
        ) : (
          report.unresponsiveVotes.map((caseItem) => (
            <div key={caseItem.requestId} className="border-t border-[var(--border)] pt-3">
              <Link href="/dashboard/requests" className="text-sm font-medium text-[var(--accent-hover)] hover:underline">
                {t("requestLabel")} {caseItem.requestId.slice(0, 8)} · {caseItem.status.replaceAll("_", " ")}
              </Link>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {t("noVoteFrom")} {caseItem.verifiers.map((verifier) => verifier.name).join(", ")}.
              </p>
            </div>
          ))
        )}
      </Card>
      <p className="text-xs text-[var(--text-secondary)]">
        {t("annualReviewDisclaimer")}
      </p>
    </div>
  );
}
