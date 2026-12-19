"use client";

import { RouteLoader } from "@/components/layout/workspace-loader";
import panel from "@/app/(portal)/role.module.css";
import layout from "@/app/(portal)/dashboard/safety.module.css";

import { TranslatedText } from "@/components/ui/translated-text";
import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, MailOpen, X } from "lucide-react";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import { Callout } from "@/components/ui/callout";
import { useToast } from "@/components/providers/toast-provider";
import { formatDateTime } from "@/lib/utils";

interface InvitationView {
  id: string;
  estateName: string;
  ownerName: string;
  role_type: "beneficiary" | "verifier";
  status: string;
  expires_at: string;
}

function InvitationsContent() {
  const params = useSearchParams();
  const { toast } = useToast();
  const tokenFromUrl = params.get("token");
  const [invitations, setInvitations] = useState<InvitationView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<"verify" | "retry" | null>(null);

  const [responding, setResponding] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/invitations/respond")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          if (cancelled) return;
          setInvitations(data.invitations || []);
          setLoadError(null);
        } else setLoadError(res.status === 403 ? "verify" : "retry");
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("retry");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const respond = async (
    payload: { invitationId?: string; token?: string; decision: "accept" | "decline" }
  ) => {
    if (responding) return;
    setResponding(true);
    try {
      const res = await fetch("/api/invitations/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ kind: "error", title: "Could not process invitation", description: data.error });
        return;
      }
      toast({
        kind: "success",
        title: payload.decision === "accept" ? "Invitation accepted" : "Invitation declined",
      });
      if (payload.token) window.history.replaceState(null, "", window.location.pathname);
      setLoading(true);
      load();
    } catch {
      toast({ kind: "error", title: "Could not confirm your response. Check your invitations before trying again." });
    } finally {
      setResponding(false);
    }
  };

  if (loading) return <RouteLoader />;

  return (
    <div className={layout.page}>
      <header className={layout.heading}>
        <div><p>Your roles</p><h1><TranslatedText name="estateInvitations" /></h1></div>
      </header>
      <div className={layout.review}>
      <div aria-busy={responding} className={panel.queue}>
      {responding && <p role="status">Saving your response…</p>}

      {loadError && <Callout tone="warning" role="alert"
        heading={loadError === "verify" ? "Verify your email to see invitations" : "Could not load invitations"}>
        {loadError === "verify" && <p>Open the verification link in your email, then check again.</p>}
        <Button type="button" variant="secondary" onClick={() => { setLoading(true); load(); }}>Check again</Button>
      </Callout>}
      {!loadError && tokenFromUrl && (
        <Card className="border-accent/40 bg-accent-soft flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">You have an estate invitation</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Confirm whether you wish to accept or decline this estate role.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={responding}
              size="sm"
              onClick={() => respond({ token: tokenFromUrl, decision: "accept" })}
            >
              <Check className="w-4 h-4" /> Accept Role
            </Button>
            <Button disabled={responding}
              size="sm"
              variant="secondary"
              onClick={() => respond({ token: tokenFromUrl, decision: "decline" })}
            >
              <X className="w-4 h-4" /> Decline
            </Button>
          </div>
        </Card>
      )}

      {!loadError && (invitations.length === 0 ? (
        <EmptyState
          icon={<MailOpen className="w-5 h-5" />}
          title="No invitations found for your email"
          description="When an estate owner invites you as a beneficiary or trusted verifier, your pending invitation will appear here."
        />
      ) : (
        <div className="space-y-3">
          {invitations.map((inv) => (
            <Card
              key={inv.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold">{inv.estateName}</h2>
                  <Badge tone="sky">{inv.role_type}</Badge>
                  <Badge
                    tone={
                      inv.status === "accepted"
                        ? "emerald"
                        : inv.status === "pending"
                          ? "amber"
                          : "rose"
                    }
                  >
                    {inv.status}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Invited by {inv.ownerName} • Expires {formatDateTime(inv.expires_at)}
                </p>
                <p className="mt-2 max-w-[45ch] text-sm text-ink-muted">
                  {inv.role_type === "beneficiary"
                    ? "This role lets you see the records assigned to you. Their contents stay sealed until the estate grants access."
                    : "This role lets you review access requests independently. Your workspace shows the request and supporting evidence."}
                </p>
              </div>
              {inv.status === "pending" && (
                <div className="flex flex-wrap gap-2">
                  <Button disabled={responding}
                    size="sm"
                    onClick={() => respond({ invitationId: inv.id, decision: "accept" })}
                  >
                    Accept
                  </Button>
                  <Button disabled={responding}
                    size="sm"
                    variant="secondary"
                    onClick={() => respond({ invitationId: inv.id, decision: "decline" })}
                  >
                    Decline
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      ))}
      </div>
      <aside className={layout.guide + " de-glass"}>
        <h2>What am I accepting?</h2>
        <p>A beneficiary can request assigned records. A trusted verifier reviews evidence and votes on requests. Check the owner’s name and the role before accepting.</p>
      </aside>
      </div>
    </div>
  );
}

export default function AcceptInvitationsPage() {
  return (
    <Suspense fallback={<RouteLoader />}>
      <InvitationsContent />
    </Suspense>
  );
}
