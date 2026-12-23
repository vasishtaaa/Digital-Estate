"use client";

import { RouteLoader } from "@/components/layout/workspace-loader";
import panel from "@/app/(portal)/role.module.css";
import layout from "@/app/(portal)/dashboard/safety.module.css";

import { TranslatedText } from "@/components/ui/translated-text";
import type { RequestEvidenceSummary } from "@/lib/api/request-summary";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  FileHeart,
  FolderKey,
  Lock,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { useEstateSelection } from "@/components/layout/estate-context";
import { EstateStatusRail } from "@/components/estate/estate-status-rail";
import { QuorumMeter } from "@/components/estate/quorum-meter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Stepper } from "@/components/ui/stepper";
import { ASSET_CATEGORY_LABELS, type AssetCategory, type EstateStatus } from "@/types/database";
import { formatBytes, formatDateTime } from "@/lib/utils";

const requestSteps = [
  { id: "assets", label: "Choose assets" }, { id: "reason", label: "Reason" },
  { id: "evidence", label: "Evidence" }, { id: "review", label: "Review" },
];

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
  estateStatus: EstateStatus;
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
  approvalCount: number;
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
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(0);
  const [tab, setTab] = useState("assets");
  const [requestStep, setRequestStep] = useState(0);
  const [claiming, setClaiming] = useState("");
  const requestForm = React.useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = requestForm.current;
    if (!form) return;
    const current = form.querySelector<HTMLElement>("fieldset:not([hidden]) legend, section[aria-label='Review request']");
    current?.focus();
  }, [requestStep]);

  useEffect(() => {
    if (!requests.some(item => item.status === "approved" && item.waiting_period_ends_at && Date.parse(item.waiting_period_ends_at) > now)) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [requests, now]);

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
          if (cancelled) return;
          setFailed(false);
          const estateList: BeneficiaryEstateView[] = eData.estates || [];
          const requestList: BeneficiaryRequestView[] = rData.requests || [];
          const matching = scopeEstateId ? estateList.filter((estate) => estate.estateId === scopeEstateId) : estateList;
          setEstates(matching);
          setNow(Date.now());
          setRequests(scopeEstateId ? requestList.filter((request) => request.estate_id === scopeEstateId) : requestList);
          const firstAccepted = matching.find(
            (x: BeneficiaryEstateView) => x.membershipStatus === "accepted" && x.assignedAssets.length > 0
          );
          if (firstAccepted) {
            setSelectedEstateId((prev) => prev || firstAccepted.estateId);
            setSelectedAssetIds((prev) =>
              prev.length > 0
                ? prev
                : firstAccepted.assignedAssets.map((a: AssignedAssetView) => a.id)
            );
          }
        } else setFailed(true);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) { setFailed(true); setLoading(false); }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, scopeEstateId]);

  const activeEstate = estates.find((e) => e.estateId === selectedEstateId && e.membershipStatus === "accepted");

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (requestStep < 3) { setRequestStep((value) => value + 1); return; }
    if (!activeEstate || activeEstate.membershipStatus !== "accepted" || !selectedAssetIds.length ||
        selectedAssetIds.some(id => !activeEstate.assignedAssets.some(asset => asset.id === id))) {
      toast({
        kind: "error",
        title: "Select at least one assigned asset to request",
      });
      return;
    }

    setSubmitting(true);
    let created = false;
    try {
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
        toast({ kind: "error", title: "Submission blocked", description: data.error });
        return;
      }

      created = true;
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
          return;
        }
      }
      toast({ kind: "success", title: "Emergency access request submitted" });
    } catch {
      toast({ kind: "error", title: created ? "Request created, but evidence upload was interrupted" : "Submission couldn’t be confirmed", description: "Review your requests before trying again." });
      return;
    } finally {
      setSubmitting(false);
      if (created) {
        setExplanation("");
        setEvidenceFile(null);
        const file = requestForm.current?.querySelector<HTMLInputElement>('input[type="file"]');
        if (file) file.value = "";
        setRequestStep(0);
      }
      load();
    }
  };

  const finalizeRelease = async (requestId: string) => {
    if (claiming) return;
    setClaiming(requestId);
    try {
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
      load();
    } catch {
      toast({ kind: "error", title: "Could not confirm the release. Check your requests." });
    } finally {
      setClaiming("");
    }
  };

  if (failed && !loading) return <div role="alert" className="space-y-3">
    <p>We couldn’t load your estates and requests.</p>
    <Button type="button" onClick={() => { setLoading(true); load(); }}>Try again</Button>
  </div>;
  if (loading) return <RouteLoader />;

  return (
    <div className={layout.page}>
      <header className={layout.heading}>
        <div><p>Shared with you</p><h1><TranslatedText name="beneficiaryTitle" /></h1>
          <div className="text-ink-muted">See what each person set aside for you, follow your requests and read released letters.</div>
        </div>
      </header>
      {estates.length === 0 ? (
        <EmptyState
          icon={<FolderKey className="w-5 h-5" />}
          title="No associated estates yet"
          description="Once an estate owner nominates you and you accept the invitation, your assigned assets appear here."
        />
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className={layout.tabs + " de-glass"} aria-label="Beneficiary workspace">
            <TabsTrigger value="assets">Assigned assets</TabsTrigger>
            <TabsTrigger value="request">Request access</TabsTrigger>
            <TabsTrigger value="messages">Messages for you</TabsTrigger>
          </TabsList>
          <TabsContent value={tab} className={tab === "request" ? panel.application : "space-y-4"}>
          {/* Associated Estates & Assigned Assets */}
          <div className="space-y-4">
            {estates.map((est) => (
              <Card key={est.estateId} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold">{est.estateName}</h2>
                      <Badge
                        tone={est.membershipStatus === "accepted" ? "emerald" : "amber"}
                      >
                        {est.membershipStatus}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {est.ownerName} · {est.relationship}
                    </p>
                  </div>
                </div>
                <EstateStatusRail status={est.estateStatus} now={now} perspective="beneficiary"
                  waitingEndsAt={requests.find((request) => request.estate_id === est.estateId && request.status === "approved")?.waiting_period_ends_at} />
                {tab === "assets" && (est.assignedAssets.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No assets have been assigned to you on this estate.
                  </p>
                ) : (
                  <div className={panel.assets}>
                    {est.assignedAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className={`rounded-lg border p-3.5 space-y-2 ${
                          asset.is_released
                            ? "border-accent/40 bg-accent-soft"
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
                            <p className="text-[11px] text-accent">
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
                ))}

                {tab === "messages" && (est.releasedMessages.length > 0 ? (
                  <div className="border-t border-[var(--border)] pt-3 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-accent flex items-center gap-1.5">
                      <FileHeart className="w-4 h-4" />
                      Released Personal Legacy Messages
                    </p>
                    {est.releasedMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-lg border border-accent/30 bg-[var(--surface-muted)] p-3.5 space-y-1.5"
                      >
                        <p className="text-sm font-semibold">{msg.title}</p>
                        <ReleasedLetter id={msg.id} />
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-ink-muted">There are no released letters for you from this estate.</p>)}
              </Card>
            ))}
          </div>

          {/* Submit Emergency Access Request */}
          {tab === "request" && activeEstate && activeEstate.assignedAssets.length > 0 && (
            <Card className={panel.form}>
              <form ref={requestForm} onSubmit={handleSubmitRequest} className="space-y-4">
                <h2 className="font-sans text-2xl font-semibold">Submit Emergency Access Request</h2>
                <Stepper aria-label="Access request steps" steps={requestSteps} current={requestStep} />
                <fieldset hidden={requestStep !== 0} disabled={requestStep !== 0} className="space-y-3">
                  <legend tabIndex={-1} className="font-medium">Choose assets</legend>
                  <FieldLabel htmlFor="reqEstate">Estate</FieldLabel>
                  <Select id="reqEstate" value={selectedEstateId} onChange={(event) => {
                    const id = event.currentTarget.value;
                    setSelectedEstateId(id);
                    setExplanation("");
                    setEvidenceFile(null);
                    setEvidenceType("medical_record");
                    setReason("incapacitated");
                    const match = estates.find((estate) => estate.estateId === id);
                    setSelectedAssetIds(match?.assignedAssets.map((asset) => asset.id) ?? []);
                  }}>
                    {estates.filter((estate) => estate.membershipStatus === "accepted" && estate.assignedAssets.length > 0).map((estate) =>
                      <option key={estate.estateId} value={estate.estateId}>{estate.estateName}</option>)}
                  </Select>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {activeEstate.assignedAssets.map((asset) => (
                      <label key={asset.id} className="flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface-muted px-3 py-2 text-sm">
                        <input type="checkbox" className="size-5 accent-accent"
                          checked={selectedAssetIds.includes(asset.id)} onChange={(event) => {
                            const selected = event.currentTarget.checked;
                            setSelectedAssetIds((current) => selected ? [...current, asset.id] : current.filter((id) => id !== asset.id));
                          }} />{asset.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset hidden={requestStep !== 1} disabled={requestStep !== 1} className="space-y-3">
                  <legend tabIndex={-1} className="font-medium">Tell us what happened</legend>
                  <FieldLabel htmlFor="reqReason">Emergency reason</FieldLabel>
                  <Select id="reqReason" value={reason} onChange={(event) => setReason(event.currentTarget.value as typeof reason)}>
                    <option value="incapacitated">Owner incapacitated</option><option value="medical_emergency">Medical emergency</option>
                    <option value="deceased">Owner deceased</option><option value="other">Other emergency</option>
                  </Select>
                  <FieldLabel htmlFor="reqExp">Supporting explanation</FieldLabel>
                  <Textarea id="reqExp" required rows={3} value={explanation} onChange={(event) => setExplanation(event.currentTarget.value)}
                    placeholder="Provide verifiable context for the trusted verifiers..." />
                </fieldset>
                <fieldset hidden={requestStep !== 2} disabled={requestStep !== 2} className="space-y-3">
                  <legend tabIndex={-1} className="font-medium">Add supporting evidence (optional)</legend>
                  <FieldLabel htmlFor="evType">Evidence type</FieldLabel>
                  <Select id="evType" value={evidenceType} onChange={(event) => setEvidenceType(event.currentTarget.value)}>
                    <option value="medical_record">Medical documentation</option><option value="death_certificate">Death certificate</option>
                    <option value="legal_affidavit">Legal affidavit</option><option value="other">Other supporting record</option>
                  </Select>
                  <FieldLabel htmlFor="evFile">Choose a private PDF, image, or text file</FieldLabel>
                  <input id="evFile" key={selectedEstateId} type="file" accept=".pdf,.png,.jpg,.jpeg,.txt"
                    onChange={(event) => setEvidenceFile(event.currentTarget.files?.[0] ?? null)} className="block w-full text-sm text-ink-muted" />
                  <p className="text-sm text-ink-muted">Demo only. Use fictional evidence. Trusted verifiers can review this document.</p>
                </fieldset>
                {requestStep === 3 && <section tabIndex={-1} aria-label="Review request" className="space-y-2 rounded-lg bg-surface-muted p-4">
                  <h3 className="font-semibold">Review your request</h3>
                  <p className="text-sm">Estate · {activeEstate.estateName}</p>
                  <ul className="ml-5 list-disc text-sm">
                    {activeEstate.assignedAssets.filter((asset) => selectedAssetIds.includes(asset.id)).map((asset) => <li key={asset.id}>{asset.name}</li>)}
                  </ul>
                  <p className="whitespace-pre-line break-words text-sm">{explanation}</p>
                  {evidenceFile && <p className="break-words text-sm text-ink-muted">Attachment · {evidenceFile.name}</p>}
                </section>}
                <div className="flex flex-wrap gap-2">
                  {requestStep > 0 && <Button type="button" variant="secondary" disabled={submitting} onClick={() => setRequestStep((value) => value - 1)}>Back</Button>}
                  <Button type="submit" loading={submitting} disabled={requestStep === 0 && selectedAssetIds.length === 0}>
                    {submitting ? "Submitting Request..." : requestStep === 3 ? "Submit Emergency Request" : "Continue"}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {/* Request Tracking */}
          {tab === "request" && requests.length > 0 && (
            <Card className="space-y-3">
              <h2 className="text-base font-semibold">My Emergency Requests</h2>
              <div className="space-y-3">
                {requests.map((r) => {
                  const approvals = r.approvalCount;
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
                      </div>
                      <QuorumMeter approvals={approvals} required={r.required_approvals_snapshot}
                        waitingEndsAt={r.status === "approved" ? r.waiting_period_ends_at : undefined} now={now} />
                      <p className="text-[var(--text-secondary)]">{r.explanation}</p>
                      {r.status === "approved" && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-brass">
                            Waiting period ends: {formatDateTime(r.waiting_period_ends_at)}
                          </span>
                          <Button size="sm" loading={claiming === r.id} disabled={!!claiming || !r.waiting_period_ends_at || !(Date.parse(r.waiting_period_ends_at) <= now)} onClick={() => finalizeRelease(r.id)}>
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
          {tab === "request" && !activeEstate?.assignedAssets.length && !requests.length && <EmptyState
            title="There are no assigned assets to request" description="When an estate assigns an asset to you, you can request access here." />}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
