"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, XCircle } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Skeleton,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { formatDateTime } from "@/lib/utils";

interface OwnerRequestItem {
  id: string;
  beneficiaryName: string;
  reason: string;
  explanation: string;
  status: string;
  required_approvals_snapshot: number;
  waiting_period_ends_at: string | null;
  submitted_at: string;
  requestedAssets: Array<{ id: string; name: string }>;
  votes: Array<{ id: string; decision: string; comment: string; voted_at: string }>;
  evidence: Array<{ id: string; original_filename: string; document_type: string }>;
}

interface UnresponsiveAlert {
  requestId: string;
  unresponsiveVerifiers: Array<{
    id: string;
    full_name: string;
    email: string;
    relationship: string;
  }>;
}

export default function OwnerEmergencyRequestsPage() {
  const { toast } = useToast();
  const [requests, setRequests] = useState<OwnerRequestItem[]>([]);
  const [unresponsiveAlerts, setUnresponsiveAlerts] = useState<UnresponsiveAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelReason, setCancelReason] = useState<Record<string, string>>({});

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/requests?scope=owner")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setRequests(data.requests || []);
          setUnresponsiveAlerts(data.unresponsiveAlerts || []);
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

  const cancelRequest = async (requestId: string) => {
    const reason =
      cancelReason[requestId]?.trim() ||
      "Owner confirmed alive and blocked unauthorized emergency request.";
    const res = await fetch(`/api/requests/${requestId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: "Cancellation failed", description: data.error });
      return;
    }
    toast({
      kind: "success",
      title: "Request cancelled",
      description: "Access release permanently blocked.",
    });
    await load();
  };

  const releaseRequest = async (requestId: string) => {
    const res = await fetch(`/api/requests/${requestId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "release" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: "Release blocked", description: data.error });
      return;
    }
    toast({ kind: "success", title: "Authorized access released" });
    await load();
  };

  if (loading) return <Skeleton className="h-80 w-full" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Emergency Access Requests</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Monitor incoming emergency access requests. As estate owner, you can cancel any
          unauthorized or fraudulent request before the waiting period completes.
        </p>
      </div>

      {unresponsiveAlerts.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/10 flex items-start gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-300">
              Verifier Unresponsive Alert
            </p>
            <p className="text-[var(--text-secondary)]">
              {unresponsiveAlerts.length} active request(s) have waited over 48 hours without
              votes from all appointed verifiers:{" "}
              {unresponsiveAlerts
                .flatMap((a) => a.unresponsiveVerifiers.map((v) => v.full_name))
                .join(", ")}
              .
            </p>
          </div>
        </Card>
      )}

      {requests.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert className="w-5 h-5" />}
          title="No emergency access requests"
          description="When a beneficiary submits an emergency request, you are notified immediately and can review or cancel it here."
        />
      ) : (
        <div className="space-y-4">
          {requests.map((r) => {
            const approvals = r.votes.filter((v) => v.decision === "approve").length;
            const cancellable = ![
              "cancelled",
              "rejected",
              "access_granted",
            ].includes(r.status);
            return (
              <Card key={r.id} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold">{r.beneficiaryName}</h2>
                      <Badge
                        tone={
                          r.status === "access_granted"
                            ? "emerald"
                            : r.status === "cancelled" || r.status === "rejected"
                              ? "rose"
                              : "amber"
                        }
                      >
                        {r.status.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Reason: {r.reason.replaceAll("_", " ")} • Submitted{" "}
                      {formatDateTime(r.submitted_at)} • Approvals: {approvals}/
                      {r.required_approvals_snapshot}
                    </p>
                  </div>
                </div>

                <p className="text-sm text-[var(--text-primary)]">{r.explanation}</p>

                <div className="flex flex-wrap gap-2 text-xs">
                  {r.requestedAssets.map((a) => (
                    <Badge key={a.id} tone="zinc">
                      {a.name}
                    </Badge>
                  ))}
                </div>

                {r.evidence.length > 0 && (
                  <div className="text-xs space-y-1">
                    <p className="font-medium text-[var(--text-secondary)]">
                      Supporting Evidence:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {r.evidence.map((ev) => (
                        <a
                          key={ev.id}
                          href={`/api/evidence/${ev.id}`}
                          className="underline text-emerald-400"
                        >
                          {ev.original_filename} ({ev.document_type})
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {r.status === "approved" && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-amber-300">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>
                        <strong>Waiting Period Active:</strong> Assets unlock after{" "}
                        {formatDateTime(r.waiting_period_ends_at)}. If you are safe, use{" "}
                        <strong>Cancel request</strong> to veto immediately.
                      </span>
                    </div>
                  </div>
                )}

                {cancellable && (
                  <div className="border-t border-[var(--border)] pt-3 flex flex-col sm:flex-row gap-2">
                    <Input
                      placeholder="Cancellation note (if blocking fraudulent request)..."
                      value={cancelReason[r.id] ?? ""}
                      onChange={(e) =>
                        setCancelReason((p) => ({ ...p, [r.id]: e.target.value }))
                      }
                    />
                    <Button variant="danger" onClick={() => cancelRequest(r.id)}>
                      <XCircle className="w-4 h-4" />
                      Cancel request
                    </Button>
                    {r.status === "approved" && (
                      <Button onClick={() => releaseRequest(r.id)}>
                        <CheckCircle2 className="w-4 h-4" />
                        Finalize Release
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
