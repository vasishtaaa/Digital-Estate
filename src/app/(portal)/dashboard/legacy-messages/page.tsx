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
import type { Beneficiary } from "@/types/database";
import { formatDateTime } from "@/lib/utils";

interface DecryptedLegacyItem {
  id: string;
  beneficiary_id: string;
  beneficiary_name: string;
  title: string;
  body: string;
  release_condition: string;
  status: string;
  attachment_filename: string | null;
  created_at: string;
}

export default function LegacyMessagesPage() {
  const { toast } = useToast();
  const [estateId, setEstateId] = useState("");
  const [messages, setMessages] = useState<DecryptedLegacyItem[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([]);
  const [loading, setLoading] = useState(true);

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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append("estateId", estateId);
    fd.append("beneficiaryId", beneficiaryId);
    fd.append("title", title);
    fd.append("body", body);
    fd.append("status", status);
    fd.append("releaseCondition", "upon_emergency_grant");
    if (attachment) fd.append("attachment", attachment);

    const res = await fetch("/api/legacy-messages", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast({ kind: "error", title: "Could not save message", description: data.error });
      return;
    }
    setTitle("");
    setBody("");
    setAttachment(null);
    toast({ kind: "success", title: "Encrypted legacy message saved" });
    await load();
  };

  const toggleStatus = async (id: string, next: "draft" | "sealed" | "revoked") => {
    const res = await fetch(`/api/legacy-messages/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (res.ok) {
      toast({ kind: "success", title: `Message marked ${next}` });
      await load();
    }
  };

  const deleteMessage = async (id: string) => {
    const res = await fetch(`/api/legacy-messages/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ kind: "success", title: "Legacy message deleted" });
      await load();
    }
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

      <Card>
        <form onSubmit={submit} className="space-y-4">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Lock className="w-4 h-4 text-emerald-500" />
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
              className="text-xs text-[var(--text-secondary)]"
            />
            <Button type="submit" disabled={!beneficiaryId}>
              Encrypt &amp; Save Letter
            </Button>
          </div>
        </form>
      </Card>

      {messages.length === 0 ? (
        <EmptyState
          icon={<FileHeart className="w-5 h-5" />}
          title="No legacy messages yet"
          description="Create heartfelt guidance or personal letters sealed until emergency access is verified."
        />
      ) : (
        <div className="space-y-4">
          {messages.map((m) => (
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
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => toggleStatus(m.id, "sealed")}
                    >
                      Seal Message
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => deleteMessage(m.id)}
                  >
                    <Trash2 className="w-4 h-4 text-rose-400" />
                  </Button>
                </div>
              </div>
              <p className="text-sm whitespace-pre-wrap rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-3.5">
                {m.body}
              </p>
              {m.attachment_filename && (
                <a
                  href={`/api/legacy-messages/${m.id}?attachment=1`}
                  className="text-xs text-emerald-400 underline inline-block"
                >
                  Download encrypted attachment ({m.attachment_filename})
                </a>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
