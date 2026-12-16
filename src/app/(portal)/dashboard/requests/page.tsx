"use client";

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
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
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

export default function OwnerRequestsPage() {
  const { toast } = useToast();
  const [data, setData] = useState<{ requests: OwnerRequest[]; now: number } | null>(null);
  const [filter, setFilter] = useState("open");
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

  const visible = data?.requests.filter((request) => filter === "open" ? openStatuses.has(request.status)
    : filter === "waiting" ? request.status === "approved" : !openStatuses.has(request.status) && request.status !== "approved");

  return (
    <div className="space-y-5">
      <PageHeader heading="Emergency Access Requests" description="Review who is asking for access and follow each verification decision." />
      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList aria-label="Request status"><TabsTrigger value="open">Open</TabsTrigger><TabsTrigger value="waiting">Waiting</TabsTrigger><TabsTrigger value="closed">Closed</TabsTrigger></TabsList>
        <TabsContent value={filter} className="space-y-4">
      {failed && <Callout tone="danger" heading="Could not load requests" role="alert"><Button type="button" variant="secondary" onClick={() => { setFailed(false); setReload((value) => value + 1); }}>Try again</Button></Callout>}
      {!data && !failed && <Skeleton className="h-60" />}
      {visible?.length === 0 && <EmptyState title="No requests in this view" description="Requests appear here when they reach this stage." />}
      {visible?.map((request) => {
        const { id, status, beneficiaryName } = request;
        const canCancel = openStatuses.has(status) || status === "approved";
        const evidence = request.evidence.map((item) => ({
          id: item.id, filename: item.original_filename, type: item.document_type, bytes: item.file_size_bytes, href: `/api/evidence/${item.id}`,
        }));
        return (
          <RequestCard key={id} heading={beneficiaryName} status={status} submitted={request.submitted_at}
            approvals={request.votes.filter((vote) => vote.decision === "approve").length} required={request.required_approvals_snapshot}
            waitingEndsAt={request.waiting_period_ends_at} waitingHours={request.waiting_period_hours_snapshot} now={data!.now}
            actions={canCancel && <div className="flex flex-wrap gap-2">
              {(["cancel", ...(status === "approved" && !request.pastDeadline ? ["release"] : [])] as const).map((item) => {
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
                  <span>{assetName}</span>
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
    </div>
  );
}
