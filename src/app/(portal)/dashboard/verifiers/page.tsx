"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, UserCheck } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Skeleton,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { PersonCard } from "@/components/estate/person-card";
import { ConfirmedAction } from "@/components/estate/confirmed-action";
import { Callout } from "@/components/ui/callout";
import { CopyButton } from "@/components/ui/copy-button";
import type { TrustedVerifier } from "@/types/database";

export default function TrustedVerifiersPage() {
  const { toast } = useToast();
  const [estateId, setEstateId] = useState("");
  const [verifiers, setVerifiers] = useState<TrustedVerifier[]>([]);
  const [requiredApprovals, setRequiredApprovals] = useState(2);
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [relationship, setRelationship] = useState("Family Counsel");
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/verifiers")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setEstateId(data.estate?.id ?? "");
          setVerifiers(data.verifiers);
          setRequiredApprovals(data.requiredApprovals);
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

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/verifiers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estateId, fullName, email, relationship }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: "Could not invite verifier", description: data.error });
      return;
    }
    setInviteUrl(data.invitationUrl ? new URL(data.invitationUrl, window.location.origin).href : null);
    setFullName("");
    setEmail("");
    toast({ kind: "success", title: "Trusted Verifier invitation created" });
    await load();
  };

  const handleRevoke = async (verifierId: string) => {
    const res = await fetch(`/api/verifiers?verifierId=${verifierId}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error("Could not remove verifier");
    toast({ kind: "success", title: "Trusted Verifier removed" });
    await load();
  };

  if (loading) return <Skeleton className="h-80 w-full" />;

  const acceptedCount = verifiers.filter((v) => v.status === "accepted").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Trusted Verifiers</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Independent people responsible for verifying emergency evidence. They never
            automatically receive access to your vault contents.
          </p>
        </div>
        <Badge tone={acceptedCount >= requiredApprovals ? "emerald" : "amber"}>
          Quorum: {acceptedCount} / {requiredApprovals} accepted
        </Badge>
      </div>

      <Card>
        <form onSubmit={handleInvite} className="space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-accent" />
            Appoint Trusted Verifier
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <FieldLabel htmlFor="vName">Full Name</FieldLabel>
              <Input
                id="vName"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Dr. Priya Nair"
              />
            </div>
            <div>
              <FieldLabel htmlFor="vEmail">Email Address</FieldLabel>
              <Input
                id="vEmail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya@example.com"
              />
            </div>
            <div>
              <FieldLabel htmlFor="vRel">Role / Relationship</FieldLabel>
              <Input
                id="vRel"
                required
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="Physician, Attorney, Close Friend"
              />
            </div>
          </div>
          <Button type="submit">Send Verifier Appointment</Button>
        </form>

        {inviteUrl && (
          <Callout className="mt-4" tone="success" heading="Verifier invitation ready">
            <p>This personal link is for the person you just invited.</p>
            <CopyButton text={inviteUrl} label="Copy invitation link" />
          </Callout>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="text-base font-semibold">Appointed Verification Committee</h2>
        {verifiers.length === 0 ? (
          <EmptyState
            icon={<UserCheck className="w-5 h-5" />}
            title="No trusted verifiers appointed"
            description="DigitalEstate defaults to 2 independent verifier approvals before any emergency request can pass."
          />
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {verifiers.map((v) => (
              <PersonCard key={v.id} name={v.full_name} relationship={v.relationship} status={v.status}
                detail="Independent review"
                actions={v.status !== "revoked" && <ConfirmedAction
                  trigger={<Button size="sm" variant="danger" type="button">Remove</Button>}
                  heading={`Remove ${v.full_name}?`}
                  consequence="They will lose the ability to review access requests for this estate."
                  confirmLabel="Remove verifier" onConfirm={() => handleRevoke(v.id)}
                />}
              />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
