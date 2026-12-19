"use client";

import { RouteLoader } from "@/components/layout/workspace-loader";
import panel from "@/app/(portal)/role.module.css";
import layout from "@/app/(portal)/dashboard/safety.module.css";

import { useAccessibility } from "@/components/providers/accessibility-provider";
import { useEffect, useState } from "react";
import { useEstateSelection } from "@/components/layout/estate-context";
import { ConfirmedAction } from "@/components/estate/confirmed-action";
import { EstateStatusRail } from "@/components/estate/estate-status-rail";
import { EvidenceList } from "@/components/estate/evidence-list";
import { RequestCard } from "@/components/estate/request-card";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldLabel } from "@/components/ui/field-label";

import { StatusPill } from "@/components/ui/status-pill";
import { Textarea } from "@/components/ui/textarea";
import type { RequestEvidenceSummary, RequestVoteSummary } from "@/lib/api/request-summary";
import type { AccessRequest, EstateStatus, VerificationDecision } from "@/types/database";

type VerifierRequest = AccessRequest & {
  estateName: string;
  estateStatus: EstateStatus;
  beneficiaryName: string;
  viewerHasVoted: boolean;
  requestedAssetCount: number;
  votes: RequestVoteSummary[];
  evidence: RequestEvidenceSummary[];
};

const pending = new Set(["submitted", "awaiting_verification", "under_review", "additional_evidence_required"]);
const decisions = [
  { value: "approve", label: "Approve Request", confirm: "Confirm approval", detail: "Your approval counts toward the required total. Any release is subject to the estate’s waiting period.", fallback: "Approved after reviewing the submitted request." },
  { value: "request_more_evidence", label: "Request Additional Evidence", confirm: "Request more evidence", detail: "The requester will be asked to add supporting information before review can continue.", fallback: "Additional supporting documentation is required." },
  { value: "reject", label: "Reject Request", confirm: "Confirm rejection", detail: "Your rejection is recorded as your independent decision for this request.", fallback: "The evidence did not support the request." },
] as const;

export default function VerifierConsolePage() {
  const { t } = useAccessibility();
  const scope = useEstateSelection("verifier");
  const { toast } = useToast();
  const [data, setData] = useState<{ requests: VerifierRequest[]; now: number } | null>(null);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/requests?scope=verifier", { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const payload: { requests: VerifierRequest[] } = await response.json();
      if (!controller.signal.aborted) {
        setData({ requests: scope ? payload.requests.filter((request) => request.estate_id === scope) : payload.requests, now: Date.now() });
        setError(false);
      }
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [reload, scope]);

  async function vote(id: string, decision: VerificationDecision, fallback: string) {
    const response = await fetch(`/api/requests/${id}/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, comment: comments[id]?.trim() || fallback }),
    });
    if (!response.ok) throw new Error();
    toast({ kind: "success", title: "Verification decision recorded" });
    setReload((value) => value + 1);
  }

  const queue = data?.requests.filter((request) => pending.has(request.status)) ?? [];
  const history = data?.requests.filter((request) => !pending.has(request.status)) ?? [];
  const focused = data?.requests[0];

  return (
    <div className={layout.page}>
      <header className={layout.heading}>
        <div><p>Independent review</p><h1>{t("verifierTitle")}</h1>
          <div className="text-ink-muted">Review the evidence and record your independent decision.</div>
        </div>
      </header>
      <div className={layout.review}>
      <div className={panel.queue}>
      {error && <Callout tone="danger" role="alert" heading="Could not load verification requests">
        <Button type="button" variant="secondary" onClick={() => { setError(false); setReload((value) => value + 1); }}>Try again</Button>
      </Callout>}
      {!data && !error && <RouteLoader />}
      {data && focused && (scope || data.requests.every((request) => request.estate_id === focused.estate_id)) && (
        <EstateStatusRail status={focused.estateStatus} waitingEndsAt={data.requests.find((request) => request.status === "approved")?.waiting_period_ends_at}
          now={data.now} perspective="verifier" />
      )}
      {data && queue.length === 0 && <EmptyState title="No requests waiting for your vote" description="New cases for estates you verify will appear here." />}
      {queue.map((request) => (
        <RequestCard key={request.id} heading={request.estateName} status={request.status} submitted={request.submitted_at} now={data!.now}
          approvals={request.votes.filter((item) => item.decision === "approve").length} required={request.required_approvals_snapshot}
          actions={request.viewerHasVoted
            ? <Callout tone="success" heading="Your independent vote has already been recorded." />
            : <>
                <FieldLabel htmlFor={`comment-${request.id}`}>Verification review comment</FieldLabel>
                <Textarea id={`comment-${request.id}`} rows={3} value={comments[request.id] ?? ""}
                  onChange={(event) => setComments((current) => ({ ...current, [request.id]: event.target.value }))} />
                <div className={panel.decisions}>{decisions.map((decision) => (
                  <ConfirmedAction key={decision.value} heading={`${decision.label} for ${request.estateName}?`}
                    consequence={decision.detail} confirmLabel={decision.confirm} onConfirm={() => vote(request.id, decision.value, decision.fallback)}
                    trigger={<Button type="button" variant="secondary">{decision.label}</Button>} />
                ))}</div>
              </>}
        >
          <p className="text-sm text-ink-muted">{request.beneficiaryName} requested {request.requestedAssetCount} {request.requestedAssetCount === 1 ? "asset" : "assets"} · {request.reason.replaceAll("_", " ")}</p>
          <p className="whitespace-pre-line break-words">{request.explanation}</p>
          <EvidenceList items={request.evidence.map((item) => ({ id: item.id, type: item.document_type, filename: item.original_filename, bytes: item.file_size_bytes, href: `/api/evidence/${item.id}` }))} />
        </RequestCard>
      ))}
      </div>
      <aside className="space-y-6">
        <div className={layout.guide + " de-glass"}>
          <h2>Before you vote</h2>
          <p>Check who made the request and whether the evidence supports their explanation. If a detail is missing, ask for more evidence.</p>
          <p>Your role lets you review the request. The owner’s vault files stay private.</p>
        </div>
      {history.length > 0 && <section className="space-y-3" aria-label="Verification history">
        <h2 className="font-sans text-2xl font-semibold">Verification history</h2>
        <ul className="divide-y divide-line">{history.map((request) => <li key={request.id} className="flex items-center justify-between gap-2 py-2">
          <span>{request.estateName}</span><StatusPill tone={request.status === "approved" || request.status === "access_granted" ? "emerald" : "rose"}>{request.status.replaceAll("_", " ")}</StatusPill>
        </li>)}</ul>
      </section>}
      </aside>
      </div>
    </div>
  );
}
