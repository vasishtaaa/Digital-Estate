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
      toast({ kind: "error", title: "Could not update appointment", description: data.error });
      return;
    }
    toast({
      kind: "success",
      title: decision === "accept" ? "Verifier role accepted" : "Verifier role declined",
    });
    await load();
  };

  const castVote = async (requestId: string, decision: VerificationDecision) => {
    const comment =
      comments[requestId]?.trim() ||
      (decision === "approve"
        ? "Verified submitted emergency evidence and confirmed legitimacy."
        : decision === "reject"
          ? "Insufficient verification or suspected premature request."
          : "Additional supporting documentation required.");

    const res = await fetch(`/api/requests/${requestId}/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, comment }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: "Vote rejected", description: data.error });
      return;
    }
    toast({
      kind: "success",
      title: `Verification decision recorded: ${decision.replaceAll("_", " ")}`,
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
          Trusted Verifier Console
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Review emergency access claims and supporting evidence independently. As a
          trusted verifier, you do not receive access to the estate owner&apos;s private
          vault documents.
        </p>
      </div>

      {pendingInvites.length > 0 && (
        <div className="space-y-3">
          {pendingInvites.map((inv) => (
            <Card key={inv.id} className="border-emerald-500/40 bg-emerald-500/5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone="amber">Verifier Onboarding</Badge>
                    <h2 className="text-base font-semibold">{inv.estateName}</h2>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {inv.ownerName} appointed you as an independent Trusted Verifier. You will
                    review emergency evidence without gaining access to private vault files.
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    size="sm"
                    onClick={() => respondToAppointment(inv.id, "accept")}
                  >
                    <CheckCircle2 className="w-4 h-4" /> Accept Appointment
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => respondToAppointment(inv.id, "decline")}
                  >
                    <XCircle className="w-4 h-4" /> Decline
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {requests.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="w-5 h-5" />}
          title="No verification requests assigned"
          description="When an estate you verify receives an emergency access request or enters Verification Required status, it will appear here."
        />
      ) : (
        <>
          <div className="space-y-4">
            <h2 className="text-base font-semibold">Pending Verification Cases</h2>
            {pending.length === 0 ? (
              <Card className="text-xs text-[var(--text-secondary)]">
                No pending requests requiring your vote right now.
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
                          <Badge tone="amber">{r.status.replaceAll("_", " ")}</Badge>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Requester: {r.beneficiaryName} • Reason:{" "}
                          {r.reason.replaceAll("_", " ")} • Requested assets:{" "}
                          {r.requestedAssetCount} (names redacted for vault privacy)
                        </p>
                      </div>
                      <Badge tone="emerald">
                        {approvals} / {r.required_approvals_snapshot} Approvals
                      </Badge>
                    </div>

                    <p className="text-sm rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3">
                      {r.explanation}
                    </p>

                    <div className="space-y-1.5 text-xs">
                      <p className="font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                        <FileSearch className="w-3.5 h-3.5 text-emerald-500" />
                        Private Supporting Evidence ({r.evidence.length})
                      </p>
                      {r.evidence.length === 0 ? (
                        <p className="text-[var(--text-secondary)]">
                          No evidence files uploaded yet.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {r.evidence.map((ev) => (
                            <a
                              key={ev.id}
                              href={`/api/evidence/${ev.id}`}
                              className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-1.5 text-emerald-400 hover:underline"
                            >
                              {ev.original_filename} ({ev.document_type.replaceAll("_", " ")})
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    {alreadyVoted ? (
                      <Badge tone="emerald">
                        Your independent vote has already been recorded.
                      </Badge>
                    ) : (
                      <div className="space-y-3 border-t border-[var(--border)] pt-3">
                        <div>
                          <FieldLabel htmlFor={`c-${r.id}`}>
                            Verification Review Comment
                          </FieldLabel>
                          <Textarea
                            id={`c-${r.id}`}
                            rows={2}
                            value={comments[r.id] ?? ""}
                            onChange={(e) =>
                              setComments((p) => ({ ...p, [r.id]: e.target.value }))
                            }
                            placeholder="Document your independent verification rationale..."
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            onClick={() => castVote(r.id, "approve")}
                          >
                            <CheckCircle2 className="w-4 h-4" /> Approve Request
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => castVote(r.id, "request_more_evidence")}
                          >
                            Request Additional Evidence
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => castVote(r.id, "reject")}
                          >
                            <XCircle className="w-4 h-4" /> Reject Request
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
              <h2 className="text-base font-semibold">Verification History</h2>
              <div className="divide-y divide-[var(--border)]">
                {history.map((r) => (
                  <div
                    key={r.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-medium">{r.estateName}</span> —{" "}
                      {r.beneficiaryName} ({r.reason.replaceAll("_", " ")})
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        tone={
                          r.status === "access_granted" || r.status === "approved"
                            ? "emerald"
                            : "rose"
                        }
                      >
                        {r.status.replaceAll("_", " ")}
                      </Badge>
                      <span className="text-[var(--text-secondary)]">
                        {formatDateTime(r.submitted_at)}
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
