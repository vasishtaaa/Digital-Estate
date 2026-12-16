"use client";

import React, { useCallback, useEffect, useState } from "react";
import { FileHeart, Lock, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/toast-provider";
import { ConfirmedAction } from "@/components/estate/confirmed-action";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Callout } from "@/components/ui/callout";
import { StatusPill } from "@/components/ui/status-pill";
import type { Beneficiary } from "@/types/database";
import { formatDateTime } from "@/lib/utils";

interface LegacySummary {
  id: string;
  beneficiary_id: string;
  beneficiary_name: string;
  title: string;
  release_condition: string;
  status: string;
  attachment_filename: string | null;
  created_at: string;
}

function LetterBody({ id }: { id: string }) {
  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  async function openLetter() {
    setLoading(true);
    try {
      const response = await fetch("/api/legacy-messages/" + id, { cache: "no-store" });
      if (!response.ok) throw new Error();
      setText((await response.json()).body);
    } catch {
      toast({ kind: "error", title: "Could not open this letter" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button type="button" size="sm" variant="secondary" disabled={loading}
        onClick={() => text === null ? void openLetter() : setText(null)}>
        {loading ? "Opening…" : text === null ? "Open letter" : "Hide letter"}
      </Button>
      {text !== null && <p className="whitespace-pre-wrap rounded-lg border border-line bg-surface-muted p-3.5 text-sm">{text}</p>}
    </div>
  );
}

export default function LegacyMessagesPage() {
  const { toast } = useToast();
  const [estateId, setEstateId] = useState("");
  const [messages, setMessages] = useState<LegacySummary[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"compose" | string>("compose");
  const [sealOpen, setSealOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [beneficiaryId, setBeneficiaryId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<"draft" | "sealed">("sealed");
  const [attachment, setAttachment] = useState<File | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/legacy-messages")
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setEstateId(data.estate?.id ?? "");
          setMessages(data.messages || []);
          setBeneficiaries(data.beneficiaries || []);
          const firstActive = (data.beneficiaries || []).find(
            (b: Beneficiary) => b.status !== "revoked"
          );
          if (firstActive) setBeneficiaryId((p) => p || firstActive.id);
          setFailed(false);
        } else setFailed(true);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) { setFailed(true); setLoading(false); }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const saveLetter = async () => {
    setSaving(true);
    const fd = new FormData();
    fd.append("estateId", estateId);
    fd.append("beneficiaryId", beneficiaryId);
    fd.append("title", title);
    fd.append("body", body);
    fd.append("status", status);
    fd.append("releaseCondition", "upon_emergency_grant");
    if (attachment) fd.append("attachment", attachment);

    const res = await fetch("/api/legacy-messages", { method: "POST", body: fd }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      toast({ kind: "error", title: "Could not save message", description: "Review the letter and try again." });
      return;
    }
    setSealOpen(false);
    setTitle("");
    setBody("");
    setAttachment(null);
    toast({ kind: "success", title: "Encrypted legacy message saved" });
    await load();
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (status === "sealed") setSealOpen(true);
    else void saveLetter();
  }

  const toggleStatus = async (id: string, next: "draft" | "sealed" | "revoked") => {
    const res = await fetch(`/api/legacy-messages/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) throw new Error();
    toast({ kind: "success", title: `Message marked ${next}` });
    await load();
  };

  const deleteMessage = async (id: string) => {
    const res = await fetch(`/api/legacy-messages/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error();
    setView("compose");
    toast({ kind: "success", title: "Legacy message deleted" });
    await load();
  };

  if (loading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Personal Legacy Messages</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Private letters and attachments encrypted with AES-256-GCM. Released to the
          designated recipient only after multi-person emergency verification.
        </p>
      </div>

      {failed && <Callout tone="danger" role="alert" heading="Could not load your letters">
        <Button type="button" variant="secondary" onClick={() => { setLoading(true); load(); }}>Try again</Button>
      </Callout>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(13rem,1fr)_minmax(0,2.5fr)]">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-sans text-xl font-semibold">Your letters</h2>
          <Button variant="secondary" type="button" size="sm" onClick={() => setView("compose")}>New letter</Button>
        </div>
        <ul className="divide-y divide-line">
          {messages.map((message) => <li key={message.id}>
            <button type="button" aria-pressed={view === message.id}
              className="flex w-full flex-wrap items-center justify-between gap-2 py-3 text-left text-sm hover:text-accent"
              onClick={() => setView(message.id)}>
              <span className="min-w-0 break-words"><strong>{message.title}</strong><span className="block text-xs text-ink-muted">To {message.beneficiary_name}</span></span>
              <StatusPill tone={message.status === "sealed" ? "emerald" : "zinc"}>{message.status}</StatusPill>
            </button>
          </li>)}
        </ul>
        {!messages.length && <p className="text-sm text-ink-muted">Saved drafts and sealed letters will appear here.</p>}
      </Card>
      {view === "compose" ? <Card>
        <form onSubmit={submit} className="space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Lock className="w-4 h-4 text-accent" />
            Compose Encrypted Legacy Letter
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-1">
              <FieldLabel htmlFor="recipient">Recipient Beneficiary</FieldLabel>
              <Select
                id="recipient"
                value={beneficiaryId}
                onChange={(e) => setBeneficiaryId(e.target.value)}
              >
                {beneficiaries.filter((b) => b.status !== "revoked").length === 0 && (
                  <option value="">Nominate a beneficiary first</option>
                )}
                {beneficiaries
                  .filter((b) => b.status !== "revoked")
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.full_name} ({b.relationship})
                    </option>
                  ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="mTitle">Letter Title</FieldLabel>
              <Input
                id="mTitle"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Personal note for my family"
              />
            </div>
            <div>
              <FieldLabel htmlFor="mStatus">Initial State</FieldLabel>
              <Select
                id="mStatus"
                value={status}
                onChange={(e) => setStatus(e.target.value as "draft" | "sealed")}
              >
                <option value="sealed">Sealed (ready for conditional release)</option>
                <option value="draft">Draft (owner only)</option>
              </Select>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="mBody">Private Message Content</FieldLabel>
            <p className="text-xs text-[var(--text-secondary)]">Keep passwords and recovery phrases out of your letter. Automatic checks can miss credentials.</p>
            <Textarea
              id="mBody"
              required
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your personal message or guidance..."
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.txt"
              onChange={(e) => setAttachment(e.target.files?.[0] ?? null)}
              aria-label="Attach a file to the letter"
              className="max-w-full text-xs text-ink-muted"
            />
            <Button type="submit" disabled={!beneficiaryId} loading={saving}>
              {status === "sealed" ? "Seal this message" : "Save encrypted draft"}
            </Button>
          </div>
        </form>
      </Card> :

      messages.filter((message) => message.id === view).length === 0 ? (
        <EmptyState
          icon={<FileHeart className="w-5 h-5" />}
          title="No legacy messages yet"
          description="Create heartfelt guidance or personal letters sealed until emergency access is verified."
        />
      ) : (
        <div className="space-y-4">
          {messages.filter((message) => message.id === view).map((m) => (
            <Card key={m.id} className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold">{m.title}</h3>
                    <Badge
                      tone={
                        m.status === "released"
                          ? "emerald"
                          : m.status === "sealed"
                            ? "sky"
                            : "amber"
                      }
                    >
                      {m.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    To: {m.beneficiary_name} • {formatDateTime(m.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {m.status === "draft" && (
                    <ConfirmedAction trigger={<Button type="button" size="sm" variant="secondary">Seal Message</Button>}
                      heading={`Seal ${m.title}?`} consequence="The recipient can open this letter after verified access is granted."
                      confirmLabel="Seal message" onConfirm={() => toggleStatus(m.id, "sealed")} />
                  )}
                  <ConfirmedAction trigger={<Button type="button" size="icon" variant="ghost" aria-label="Delete letter"><Trash2 aria-hidden className="size-4 text-danger" /></Button>}
                    heading={`Delete ${m.title}?`} consequence="The letter and its attached file will be permanently removed."
                    confirmLabel="Delete letter" onConfirm={() => deleteMessage(m.id)} />
                </div>
              </div>
              <LetterBody id={m.id} />
              {m.attachment_filename && (
                <a
                  href={`/api/legacy-messages/${m.id}?attachment=1`}
                  className="text-xs text-accent underline inline-block"
                >
                  Download encrypted attachment ({m.attachment_filename})
                </a>
              )}
            </Card>
          ))}
        </div>
      )}
      </div>
      <AlertDialog open={sealOpen} onOpenChange={setSealOpen} heading={`Seal ${title}?`}
        description="The letter will be encrypted. The recipient can open it after verified access is granted."
        confirmLabel="Seal this message" onConfirm={() => { void saveLetter(); }} busy={saving} />
    </div>
  );
}
