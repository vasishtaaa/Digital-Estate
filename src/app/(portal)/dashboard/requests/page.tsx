"use client";

import { RouteLoader } from "@/components/layout/workspace-loader";
import s from "../safety.module.css";

import { useEffect, useState } from "react";
import type { RequestEvidenceSummary, RequestVoteSummary } from "@/lib/api/request-summary";
import type { AccessRequest } from "@/types/database";
import { EvidenceList } from "@/components/estate/evidence-list";
import { RequestCard } from "@/components/estate/request-card";
import { ConfirmedAction } from "@/components/estate/confirmed-action";
import { useToast } from "@/components/providers/toast-provider";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldLabel } from "@/components/ui/field-label";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

type OwnerRequest = AccessRequest & {
  beneficiaryName: string;
  pastDeadline?: boolean;
  pendingVerifiers?: string[];
  requestedAssets: { id: string; name: string }[];
  votes: RequestVoteSummary[];
  evidence: RequestEvidenceSummary[];
  activeGrants?: { id: string; assetId: string; expiresAt: string }[];
};

const openStatuses = new Set(["submitted", "awaiting_verification", "under_review", "additional_evidence_required"]);

const stages = {
  open: ["Open", "New requests appear here while your verifiers review the evidence."],
  waiting: ["Waiting", "Approved requests appear here until access is released or cancelled."],
  active: ["Active", "You can revoke access to individual records here while a grant is active."],
  closed: ["Closed", "Past requests with no remaining access appear here."],
};

function stageOf(request: OwnerRequest) {
  if (request.activeGrants?.length) return "active";
  if (openStatuses.has(request.status)) return "open";
  return request.status === "approved" ? "waiting" : "closed";
}

export default function OwnerRequestsPage() {
  const { toast } = useToast();
  const [data, setData] = useState<{ requests: OwnerRequest[]; now: number } | null>(null);
  const [filter, setFilter] = useState<keyof typeof stages>("open");
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [dialog, setDialog] = useState<{ id: string; action: "cancel" | "release" } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/requests?scope=owner", { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const { requests } = await response.json();
      if (!controller.signal.aborted) { setData({ requests, now: Date.now() }); setFailed(false); }
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [reload]);

  async function applyAction(id: string, action: "cancel" | "release") {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/requests/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "cancel" ? { action, reason: note.trim() || "Estate owner cancelled the request." } : { action }),
      });
      if (!response.ok) throw new Error();
      setDialog(null);
      setNote("");
      setReload((value) => value + 1);
      toast({ kind: "success", title: action === "cancel" ? "Access request cancelled" : "Access released" });
    } catch {
      toast({ kind: "error", title: action === "cancel" ? "Could not cancel the request" : "Could not release access", description: "Check the request status and try again." });
    } finally {
      setBusy(false);
    }
  }

  async function revokeGrant(id: string) {
    const response = await fetch(`/api/grants/${id}/revoke`, { method: "POST" });
    if (!response.ok) throw new Error();
    toast({ kind: "success", title: "Access grant revoked" });
    setReload((value) => value + 1);
  }

  const [clock, setClock] = useState(0);
  const now = Math.max(clock, data?.now ?? 0);
  const waiting = data?.requests.some(r => r.status === "approved" && !r.pastDeadline &&
    r.waiting_period_ends_at && Date.parse(r.waiting_period_ends_at) > now);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  const visible = data?.requests.filter(request => stageOf(request) === filter);

  return (
    <div className={s.page}>
      <header className={s.heading}>
        <div><p>Emergency access</p><h1>Emergency Access Requests</h1></div>
        <Link href="/dashboard/verifiers">Your trusted verifiers <ArrowRight size={16} aria-hidden /></Link>
      </header>
      <div className={s.review}>
      <Tabs value={filter} onValueChange={value => setFilter(value as keyof typeof stages)}>
        <TabsList aria-label="Request status" className={s.tabs + " de-glass"}>
          {Object.entries(stages).map(([key, [label]]) => (
            <TabsTrigger key={key} value={key}>{label} {data && <span>{data.requests.filter(r => stageOf(r) === key).length}</span>}</TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={filter} className="space-y-4">
      {failed && <Callout tone="danger" heading="Could not load requests" role="alert"><Button type="button" variant="secondary" onClick={() => { setFailed(false); setReload((value) => value + 1); }}>Try again</Button></Callout>}
      {!data && !failed && <RouteLoader />}
      {visible?.length === 0 && <EmptyState title={filter === "active" ? "No active grants" : "No requests in this view"} description={stages[filter][1]} />}
      {visible?.map((request) => {
        const { id, status, beneficiaryName } = request;
        const canCancel = openStatuses.has(status) || status === "approved";
        const canRelease = status === "approved" && !request.pastDeadline &&
          request.waiting_period_ends_at && Date.parse(request.waiting_period_ends_at) <= now;
        const evidence = request.evidence.map((item) => ({
          id: item.id, filename: item.original_filename, type: item.document_type, bytes: item.file_size_bytes, href: `/api/evidence/${item.id}`,
        }));
        return (
          <RequestCard key={id} heading={beneficiaryName} status={status} submitted={request.submitted_at}
            approvals={request.votes.filter((vote) => vote.decision === "approve").length} required={request.required_approvals_snapshot}
            waitingEndsAt={request.waiting_period_ends_at} waitingHours={request.waiting_period_hours_snapshot} now={data!.now}
            actions={canCancel && <div className="flex flex-wrap gap-2">
              {(["cancel", ...(canRelease ? ["release"] : [])] as const).map((item) => {
                const action = item === "cancel" ? "cancel" : "release";
                const release = action === "release";
                const label = release ? "Release access" : "Cancel request";
                return (
                  <AlertDialog key={action} open={dialog?.id === id && dialog.action === action}
                    onOpenChange={(open) => { setDialog(open ? { id, action } : null); setNote(""); }}
                    trigger={<Button type="button" variant={release ? "primary" : "danger"}>{label}</Button>}
                    heading={release ? `Release access for ${beneficiaryName}?` : `Cancel the request from ${beneficiaryName}?`}
                    description={release ? "The beneficiary will receive a time-limited grant for the approved records." : "This request will close. Any future access requires a new request."}
                    confirmLabel={label} busy={busy} onConfirm={() => { void applyAction(id, action); }}>
                    {!release && <div><FieldLabel htmlFor={`note-${id}`}>Cancellation note (optional)</FieldLabel>
                      <Textarea id={`note-${id}`} value={note} onChange={(event) => setNote(event.target.value)} rows={2} /></div>}
                  </AlertDialog>
                );
              })}
            </div>}
          >
            {canCancel && request.pastDeadline && (
              <Callout heading="Request expired" tone="warning">
                Cancel this request so the beneficiary can submit a new one.
              </Callout>
            )}
            {!request.pastDeadline && !!request.pendingVerifiers?.length && (
              <Callout heading="Still awaiting votes after 48 hours">
                {request.pendingVerifiers.join(", ")}
              </Callout>
            )}
            <p className="text-sm text-ink-muted">Reason · {request.reason.replaceAll("_", " ")}</p>
            <p className="whitespace-pre-line break-words text-sm">{request.explanation}</p>
            <div className="flex flex-wrap gap-2">{request.requestedAssets.map((asset) => <Badge key={asset.id}>{asset.name}</Badge>)}</div>
            <EvidenceList items={evidence} />
            {!!request.activeGrants?.length && <section className="space-y-2">
              <h3 className="text-base font-semibold">Active grants</h3>
              {request.activeGrants.map((grant) => {
                const assetName = request.requestedAssets.find((asset) => asset.id === grant.assetId)?.name ?? "Assigned asset";
                return <div key={grant.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
                  <div>{assetName}<p className="text-sm text-ink-muted">Expires {new Date(grant.expiresAt).toLocaleString()}</p></div>
                  <ConfirmedAction trigger={<Button type="button" size="sm" variant="danger">Revoke access</Button>}
                    heading={`Revoke access to ${assetName}?`} consequence={`${beneficiaryName} will lose access to this asset.`}
                    confirmLabel="Revoke access" onConfirm={() => revokeGrant(grant.id)} />
                </div>;
              })}
            </section>}
          </RequestCard>
        );
      })}
        </TabsContent>
      </Tabs>
      <aside className={s.guide + " de-glass"}>
        <h2>What can they open?</h2>
        <p>Check the name and the records in each request. You can cancel before release, even after your verifiers approve.</p>
        <p>Once access begins, open Active to see when it ends or revoke it for a single record.</p>
        <Link href="/dashboard/trust-graph">See who’s connected <ArrowRight size={16} aria-hidden /></Link>
      </aside>
      </div>
    </div>
  );
}
