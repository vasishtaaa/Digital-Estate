"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileSearch, ShieldCheck, XCircle } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import {
  localeForLanguage,
  localizeDocumentType,
  localizeReason,
  localizeStatus,
} from "@/i18n/format";
import { formatDateTime } from "@/lib/utils";
import type { VerificationDecision } from "@/types/database";

interface VerifierRequestItem {
  id: string;
  estateName: string;
  estateStatus: string;
  beneficiaryName: string;
  reason: string;
  explanation: string;
  status: string;
  required_approvals_snapshot: number;
  requestedAssetCount: number;
  submitted_at: string;
  votes: Array<{
    id: string;
    verifier_user_id: string;
    decision: string;
    comment: string;
    voted_at: string;
  }>;
  evidence: Array<{
    id: string;
    original_filename: string;
    document_type: string;
    description: string;
  }>;
}

interface PendingVerifierInvite {
  id: string;
  estateName: string;
  ownerName: string;
  role_type: "beneficiary" | "verifier";
  status: string;
  expires_at: string;
}

export default function VerifierConsolePage() {
  const { toast } = useToast();
  const { language, t } = useAccessibility();
  const [requests, setRequests] = useState<VerifierRequestItem[]>([]);
  const [pendingInvites, setPendingInvites] = useState<PendingVerifierInvite[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [comments, setComments] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/requests?scope=verifier"),
      fetch("/api/auth/me"),
      fetch("/api/invitations/respond"),
    ])
      .then(async ([rRes, meRes, invRes]) => {
        if (cancelled) return;
        if (rRes.ok) {
          const data = await rRes.json();
          setRequests(data.requests || []);
        }
        if (meRes.ok) {
          const me = await meRes.json();
          setCurrentUserId(me.user?.id || "");
        }
        if (invRes.ok) {
          const invData = await invRes.json();
          setPendingInvites(
            (invData.invitations || []).filter(
              (i: PendingVerifierInvite) =>
                i.role_type === "verifier" && i.status === "pending"
            )
          );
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

  const respondToAppointment = async (
    invitationId: string,
    decision: "accept" | "decline"
  ) => {
    const res = await fetch("/api/invitations/respond", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invitationId, decision }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: t("couldNotUpdateAppointment"), description: data.error });
      return;
    }
    toast({
      kind: "success",
      title: decision === "accept" ? t("appointmentAccepted") : t("appointmentDeclined"),
    });
    await load();
  };

  const castVote = async (requestId: string, decision: VerificationDecision) => {
    const comment =
      comments[requestId]?.trim() ||
      (decision === "approve"
        ? t("approveDecision")
        : decision === "reject"
          ? t("insufficientEvidenceDecision")
          : t("evidenceDecision"));

    const res = await fetch(`/api/requests/${requestId}/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, comment }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: t("voteRejected"), description: data.error });
      return;
    }
    toast({
      kind: "success",
      title: t("verificationDecisionRecorded"),
    });
    await load();
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  const pending = requests.filter((r) =>
    ["submitted", "awaiting_verification", "under_review", "additional_evidence_required"].includes(
      r.status
    )
  );
  const history = requests.filter((r) => !pending.includes(r));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("verifierTitle")}
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          {t("verifierDescription")}
        </p>
      </div>

      {pendingInvites.length > 0 && (
        <div className="space-y-3">
          {pendingInvites.map((inv) => (
            <Card key={inv.id} className="border-emerald-500/40 bg-emerald-500/5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone="amber">{t("verifierInvite")}</Badge>
                    <h2 className="text-base font-semibold">{inv.estateName}</h2>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {inv.ownerName}: {t("appointedAsVerifier")}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    size="sm"
                    onClick={() => respondToAppointment(inv.id, "accept")}
                  >
                    <CheckCircle2 className="w-4 h-4" /> {t("acceptAppointment")}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => respondToAppointment(inv.id, "decline")}
                  >
                    <XCircle className="w-4 h-4" /> {t("decline")}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {requests.length === 0 ? (
        <EmptyState
          headingLevel="h2"
          icon={<ShieldCheck className="w-5 h-5" />}
          title={t("noVerificationRequests")}
          description={t("noVerificationRequestsDescription")}
        />
      ) : (
        <>
          <div className="space-y-4">
            <h2 className="text-base font-semibold">{t("pendingCases")}</h2>
            {pending.length === 0 ? (
              <Card className="text-xs text-[var(--text-secondary)]">
                {t("noPendingCases")}
              </Card>
            ) : (
              pending.map((r) => {
                const alreadyVoted = r.votes.some(
                  (v) => v.verifier_user_id === currentUserId
                );
                const approvals = r.votes.filter((v) => v.decision === "approve").length;
                return (
                  <Card key={r.id} className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-semibold">{r.estateName}</h3>
                          <Badge tone="amber">{localizeStatus(r.status, t)}</Badge>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {t("requester")}: {r.beneficiaryName} • {t("reason")}:{" "}
                          {localizeReason(r.reason, t)} • {t("requestCount")}:{" "}
                          {r.requestedAssetCount} ({t("namesHidden")})
                        </p>
                      </div>
                      <Badge tone="emerald">
                        {approvals} / {r.required_approvals_snapshot} {t("approvalsCount")}
                      </Badge>
                    </div>

                    <p className="text-sm rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3">
                      {r.explanation}
                    </p>

                    <div className="space-y-1.5 text-xs">
                      <p className="font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                        <FileSearch className="w-3.5 h-3.5 text-emerald-500" />
                        {t("privateSupportingEvidence")} ({r.evidence.length})
                      </p>
                      {r.evidence.length === 0 ? (
                        <p className="text-[var(--text-secondary)]">
                          {t("noEvidenceUploaded")}
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {r.evidence.map((ev) => (
                            <a
                              key={ev.id}
                              href={`/api/evidence/${ev.id}`}
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-emerald-400 hover:underline"
                            >
                              {ev.original_filename} ({localizeDocumentType(ev.document_type, t)})
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    {alreadyVoted ? (
                      <Badge tone="emerald">
                        {t("voteRecorded")}
                      </Badge>
                    ) : (
                      <div className="space-y-3 border-t border-[var(--border)] pt-3">
                        <div>
                          <FieldLabel htmlFor={`c-${r.id}`}>
                            {t("verificationComment")}
                          </FieldLabel>
                          <Textarea
                            id={`c-${r.id}`}
                            rows={2}
                            value={comments[r.id] ?? ""}
                            onChange={(e) =>
                              setComments((p) => ({ ...p, [r.id]: e.target.value }))
                            }
                            placeholder={t("verificationCommentPlaceholder")}
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            onClick={() => castVote(r.id, "approve")}
                          >
                            <CheckCircle2 className="w-4 h-4" /> {t("approveRequest")}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => castVote(r.id, "request_more_evidence")}
                          >
                            {t("requestMoreEvidence")}
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => castVote(r.id, "reject")}
                          >
                            <XCircle className="w-4 h-4" /> {t("rejectRequest")}
                          </Button>
                        </div>
                      </div>
                    )}
                  </Card>
                );
              })
            )}
          </div>

          {history.length > 0 && (
            <Card className="space-y-3">
              <h2 className="text-base font-semibold">{t("verificationHistory")}</h2>
              <div className="divide-y divide-[var(--border)]">
                {history.map((r) => (
                  <div
                    key={r.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-medium">{r.estateName}</span> —{" "}
                      {r.beneficiaryName} ({localizeReason(r.reason, t)})
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        tone={
                          r.status === "access_granted" || r.status === "approved"
                            ? "emerald"
                            : "rose"
                        }
                      >
                        {localizeStatus(r.status, t)}
                      </Badge>
                      <span className="text-[var(--text-secondary)]">
                        {formatDateTime(r.submitted_at, localeForLanguage(language))}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
