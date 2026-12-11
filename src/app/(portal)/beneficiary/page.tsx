"use client";

import type { RequestEvidenceSummary, RequestVoteSummary } from "@/lib/api/request-summary";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  FileHeart,
  FolderKey,
  Lock,
  ShieldAlert,
  Upload,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { useEstateSelection } from "@/components/layout/estate-context";
import { ASSET_CATEGORY_LABELS, type AssetCategory } from "@/types/database";
import { formatBytes, formatDateTime } from "@/lib/utils";

interface AssignedAssetView {
  id: string;
  name: string;
  category: AssetCategory;
  institution_name: string;
  masked_reference: string;
  description: string;
  access_conditions: string;
  permission_level: "view" | "download" | "view_and_download";
  is_released: boolean;
  grant_expires_at: string | null;
  files: Array<{
    id: string;
    sanitized_filename: string;
    mime_type: string;
    file_size_bytes: number;
    preview_safe: boolean;
  }>;
}

interface BeneficiaryEstateView {
  beneficiaryId: string;
  membershipStatus: string;
  relationship: string;
  estateId: string;
  estateName: string;
  estateStatus: string;
  ownerName: string;
  assignedAssets: AssignedAssetView[];
  releasedMessages: Array<{
    id: string;
    title: string;
    attachment_filename: string | null;
    created_at: string;
  }>;
}

interface BeneficiaryRequestView {
  id: string;
  estateId: string;
  estate_id: string;
  estateName: string;
  reason: string;
  explanation: string;
  status: string;
  required_approvals_snapshot: number;
  waiting_period_ends_at: string | null;
  submitted_at: string;
  requestedAssets: Array<{ id: string; name: string }>;
  votes: RequestVoteSummary[];
  evidence: RequestEvidenceSummary[];
}

function ReleasedLetter({ id }: { id: string }) {
  const [body, setBody] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  async function open() {
    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch("/api/legacy-messages/" + id, { cache: "no-store" });
      if (!response.ok) throw new Error();
      setBody((await response.json()).body);
    } catch { setFailed(true); }
    finally { setLoading(false); }
  }
  if (body !== null) return <p className="text-xs whitespace-pre-wrap leading-relaxed">{body}</p>;
  return <><Button type="button" disabled={loading} onClick={open}>{loading ? "Opening..." : "Read letter"}</Button>
    {failed && <p role="status">This letter could not be opened.</p>}</>;
}

export default function BeneficiaryPortalPage() {
  const { toast } = useToast();
  const scopeEstateId = useEstateSelection("beneficiary");
  const [estates, setEstates] = useState<BeneficiaryEstateView[]>([]);
  const [requests, setRequests] = useState<BeneficiaryRequestView[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedEstateId, setSelectedEstateId] = useState("");
  const [reason, setReason] = useState<
    "deceased" | "incapacitated" | "medical_emergency" | "other"
  >("incapacitated");
  const [explanation, setExplanation] = useState("");
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidenceType, setEvidenceType] = useState("medical_record");
  const [submitting, setSubmitting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/beneficiary/estates"),
      fetch("/api/requests?scope=beneficiary"),
    ])
      .then(async ([eRes, rRes]) => {
        if (cancelled) return;
        if (eRes.ok && rRes.ok) {
          const eData = await eRes.json();
          const rData = await rRes.json();
          const estateList: BeneficiaryEstateView[] = eData.estates || [];
          const requestList: BeneficiaryRequestView[] = rData.requests || [];
          const matching = scopeEstateId ? estateList.filter((estate) => estate.estateId === scopeEstateId) : estateList;
          setEstates(matching);
          setRequests(scopeEstateId ? requestList.filter((request) => request.estate_id === scopeEstateId) : requestList);
          const firstAccepted = matching.find(
            (x: BeneficiaryEstateView) => x.membershipStatus === "accepted"
          );
          if (firstAccepted) {
            setSelectedEstateId((prev) => prev || firstAccepted.estateId);
            setSelectedAssetIds((prev) =>
              prev.length > 0
                ? prev
                : firstAccepted.assignedAssets.map((a: AssignedAssetView) => a.id)
            );
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, scopeEstateId]);

  const activeEstate = estates.find((e) => e.estateId === selectedEstateId);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEstateId || selectedAssetIds.length === 0) {
      toast({
        kind: "error",
        title: "Select at least one assigned asset to request",
      });
      return;
    }

    setSubmitting(true);
    const res = await fetch("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        estateId: selectedEstateId,
        reason,
        explanation,
        assetIds: selectedAssetIds,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSubmitting(false);
      toast({ kind: "error", title: "Submission blocked", description: data.error });
      return;
    }

    if (evidenceFile) {
      const fd = new FormData();
      fd.append("file", evidenceFile);
      fd.append("documentType", evidenceType);
      fd.append("description", "Supporting documentation submitted with emergency request.");
      const evRes = await fetch(`/api/requests/${data.request.id}/evidence`, {
        method: "POST",
        body: fd,
      });
      if (!evRes.ok) {
        const evErr = await evRes.json().catch(() => ({}));
        toast({
          kind: "error",
          title: "Request created, but evidence upload rejected",
          description: evErr.error,
        });
      }
    }

    setSubmitting(false);
    setExplanation("");
    setEvidenceFile(null);
    toast({
      kind: "success",
      title: "Emergency access request submitted",
      description: "Owner and independent trusted verifiers have been notified.",
    });
    await load();
  };

  const finalizeRelease = async (requestId: string) => {
    const res = await fetch(`/api/requests/${requestId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "release" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: "Waiting period active", description: data.error });
      return;
    }
    toast({ kind: "success", title: "Authorized assets unlocked!" });
    await load();
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Beneficiary Portal</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          View estates that nominated you, inspect your explicitly assigned records,
          submit emergency access requests, and access released documents.
        </p>
      </div>

      {estates.length === 0 ? (
        <EmptyState
          icon={<FolderKey className="w-5 h-5" />}
          title="No associated estates yet"
          description="Once an estate owner nominates you and you accept the invitation, your assigned assets appear here."
        />
      ) : (
        <>
          {/* Associated Estates & Assigned Assets */}
          <div className="space-y-4">
            {estates.map((est) => (
              <Card key={est.estateId} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold">{est.estateName}</h2>
                      <Badge
                        tone={est.membershipStatus === "accepted" ? "emerald" : "amber"}
                      >
                        {est.membershipStatus}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Owner: {est.ownerName} • Your relationship: {est.relationship}
                    </p>
                  </div>
                  <Badge tone="zinc">
                    Estate State: {est.estateStatus.replaceAll("_", " ")}
                  </Badge>
                </div>

                {est.assignedAssets.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No assets have been assigned to you on this estate.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {est.assignedAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className={`rounded-lg border p-3.5 space-y-2 ${
                          asset.is_released
                            ? "border-emerald-500/40 bg-emerald-500/5"
                            : "border-[var(--border)] bg-[var(--surface-muted)]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold">{asset.name}</p>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              {ASSET_CATEGORY_LABELS[asset.category]} • Permission:{" "}
                              {asset.permission_level.replaceAll("_", " ")}
                            </p>
                          </div>
                          {asset.is_released ? (
                            <Badge tone="emerald">Released</Badge>
                          ) : (
                            <Badge tone="zinc">
                              <Lock className="w-3 h-3" /> Locked
                            </Badge>
                          )}
                        </div>

                        {asset.is_released ? (
                          <div className="space-y-2 pt-1 text-xs">
                            <p className="text-[var(--text-secondary)]">
                              {asset.institution_name} • {asset.masked_reference}
                            </p>
                            <p>{asset.description}</p>
                            <p className="text-[11px] text-emerald-400">
                              Access grant expires: {formatDateTime(asset.grant_expires_at)}
                            </p>
                            {asset.files.map((f) => (
                              <div
                                key={f.id}
                                className="flex items-center justify-between gap-2 rounded border border-[var(--border)] bg-[var(--surface)] p-2"
                              >
                                <span className="truncate font-mono">
                                  {f.sanitized_filename} ({formatBytes(f.file_size_bytes)})
                                </span>
                                <div className="flex gap-1.5 shrink-0">
                                  {f.preview_safe &&
                                    asset.permission_level !== "download" && (
                                      <a
                                        href={`/api/vault/files/${f.id}?mode=preview`}
                                        target="_blank"
                                      >
                                        <Button size="sm" variant="secondary">
                                          <Eye className="w-3.5 h-3.5" />
                                        </Button>
                                      </a>
                                    )}
                                  {asset.permission_level !== "view" && (
                                    <a href={`/api/vault/files/${f.id}?mode=download`}>
                                      <Button size="sm">
                                        <Download className="w-3.5 h-3.5" />
                                      </Button>
                                    </a>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-[var(--text-secondary)]">
                            Private contents and encrypted attachments remain locked until
                            multi-person verification and waiting period release.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {est.releasedMessages.length > 0 && (
                  <div className="border-t border-[var(--border)] pt-3 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <FileHeart className="w-4 h-4" />
                      Released Personal Legacy Messages
                    </p>
                    {est.releasedMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-lg border border-emerald-500/30 bg-[var(--surface-muted)] p-3.5 space-y-1.5"
                      >
                        <p className="text-sm font-semibold">{msg.title}</p>
                        <ReleasedLetter id={msg.id} />
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>

          {/* Submit Emergency Access Request */}
          {activeEstate && activeEstate.assignedAssets.length > 0 && (
            <Card>
              <form onSubmit={handleSubmitRequest} className="space-y-4">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-400" />
                  Submit Emergency Access Request
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel htmlFor="reqEstate">Estate</FieldLabel>
                    <Select
                      id="reqEstate"
                      value={selectedEstateId}
                      onChange={(e) => {
                        const eid = e.target.value;
                        setSelectedEstateId(eid);
                        const match = estates.find((x) => x.estateId === eid);
                        setSelectedAssetIds(
                          match?.assignedAssets.map((a) => a.id) ?? []
                        );
                      }}
                    >
                      {estates
                        .filter((e) => e.membershipStatus === "accepted")
                        .map((e) => (
                          <option key={e.estateId} value={e.estateId}>
                            {e.estateName}
                          </option>
                        ))}
                    </Select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="reqReason">Emergency Reason</FieldLabel>
                    <Select
                      id="reqReason"
                      value={reason}
                      onChange={(e) =>
                        setReason(
                          e.target.value as
                            | "deceased"
                            | "incapacitated"
                            | "medical_emergency"
                            | "other"
                        )
                      }
                    >
                      <option value="incapacitated">Owner Incapacitated</option>
                      <option value="medical_emergency">Medical Emergency</option>
                      <option value="deceased">Owner Deceased</option>
                      <option value="other">Other Verified Emergency</option>
                    </Select>
                  </div>
                </div>

                <div>
                  <FieldLabel>Requested Assigned Assets</FieldLabel>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeEstate.assignedAssets.map((a) => {
                      const checked = selectedAssetIds.includes(a.id);
                      return (
                        <label
                          key={a.id}
                          className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-xs cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedAssetIds((prev) =>
                                e.target.checked
                                  ? [...prev, a.id]
                                  : prev.filter((x) => x !== a.id)
                              )
                            }
                            className="accent-emerald-500"
                          />
                          <span>{a.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <FieldLabel htmlFor="reqExp">Supporting Explanation</FieldLabel>
                  <Textarea
                    id="reqExp"
                    required
                    rows={3}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder="Provide verifiable context for the trusted verifiers..."
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <FieldLabel htmlFor="evType">Supporting Evidence Type</FieldLabel>
                    <Select
                      id="evType"
                      value={evidenceType}
                      onChange={(e) => setEvidenceType(e.target.value)}
                    >
                      <option value="medical_record">Medical Documentation</option>
                      <option value="death_certificate">Death Certificate</option>
                      <option value="legal_affidavit">Legal Affidavit</option>
                      <option value="other">Other Supporting Record</option>
                    </Select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="evFile">
                      Upload Private Evidence (PDF/Image/TXT, optional)
                    </FieldLabel>
                    <input
                      id="evFile"
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.txt"
                      onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                      className="text-xs text-[var(--text-secondary)] block w-full"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-[var(--text-secondary)]">
                  Note: Supporting documents are stored privately and reviewed by
                  independent trusted verifiers. DigitalEstate does not claim automatic
                  government document authentication.
                </p>

                <Button type="submit" disabled={submitting}>
                  <Upload className="w-4 h-4" />
                  {submitting ? "Submitting Request..." : "Submit Emergency Request"}
                </Button>
              </form>
            </Card>
          )}

          {/* Request Tracking */}
          {requests.length > 0 && (
            <Card className="space-y-3">
              <h2 className="text-base font-semibold">My Emergency Requests</h2>
              <div className="space-y-3">
                {requests.map((r) => {
                  const approvals = r.votes.filter((v) => v.decision === "approve").length;
                  return (
                    <div
                      key={r.id}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm">{r.estateName}</span>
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
                        <span>
                          Approvals: {approvals}/{r.required_approvals_snapshot}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)]">{r.explanation}</p>
                      {r.status === "approved" && (
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-amber-400">
                            Waiting period ends: {formatDateTime(r.waiting_period_ends_at)}
                          </span>
                          <Button size="sm" onClick={() => finalizeRelease(r.id)}>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Claim Released Access
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
