"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Copy, ShieldCheck, Trash2, UserCheck } from "lucide-react";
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
import { classifyVerifierRelationshipGroup } from "@/lib/services/access-engine";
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
          setEstateId(data.estate.id);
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
    setInviteUrl(data.invitationUrl);
    setFullName("");
    setEmail("");
    toast({ kind: "success", title: "Trusted Verifier invitation created" });
    await load();
  };

  const handleRevoke = async (verifierId: string) => {
    const res = await fetch(`/api/verifiers?verifierId=${verifierId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast({ kind: "success", title: "Trusted Verifier removed" });
      await load();
    }
  };

  if (loading) return <Skeleton className="h-80 w-full" />;

  const acceptedVerifiers = verifiers.filter((v) => v.status === "accepted");
  const acceptedCount = acceptedVerifiers.length;
  const distinctGroups = new Set(
    acceptedVerifiers.map((v) => classifyVerifierRelationshipGroup(v.relationship))
  );
  const diversityMet =
    requiredApprovals < 2 ? acceptedCount >= 1 : distinctGroups.size >= 2;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Trusted Verifiers</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Independent people responsible for verifying emergency evidence. Quorum requires
            approvals from verifiers in different relationship groups (e.g., Legal + Medical).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={acceptedCount >= requiredApprovals ? "emerald" : "amber"}>
            Quorum: {acceptedCount} / {requiredApprovals} accepted
          </Badge>
          <Badge tone={diversityMet ? "emerald" : "amber"}>
            Groups: {distinctGroups.size} / {requiredApprovals >= 2 ? 2 : 1}
          </Badge>
        </div>
      </div>

      {!diversityMet && acceptedCount > 0 && (
        <Card className="border-amber-500/30 bg-amber-500/5 flex items-start gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">
              Relationship-Group Quorum Rule:
            </strong>{" "}
            Emergency release requires approvals from at least 2 distinct relationship groups
            (such as Legal, Medical, Family, Financial, or Community). Appoint an accepted
            verifier from another group.
          </p>
        </Card>
      )}

      <Card>
        <form onSubmit={handleInvite} className="space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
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
          <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs flex items-center justify-between gap-2">
            <code className="truncate">{inviteUrl}</code>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                navigator.clipboard.writeText(`${window.location.origin}${inviteUrl}`);
                toast({ kind: "info", title: "Verifier invite link copied" });
              }}
            >
              <Copy className="w-3.5 h-3.5" />
            </Button>
          </div>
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
              <div
                key={v.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">{v.full_name}</p>
                    <Badge tone="sky">
                      {classifyVerifierRelationshipGroup(v.relationship)}
                    </Badge>
                    <Badge
                      tone={
                        v.status === "accepted"
                          ? "emerald"
                          : v.status === "invited"
                            ? "amber"
                            : "rose"
                      }
                    >
                      {v.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {v.email} • {v.relationship}
                  </p>
                </div>
                {v.status !== "revoked" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleRevoke(v.id)}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                    Remove
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
