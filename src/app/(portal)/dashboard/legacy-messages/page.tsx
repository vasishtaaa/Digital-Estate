"use client";

import { RouteLoader } from "@/components/layout/workspace-loader";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Lock, Mail, Paperclip, PenLine, Trash2 } from "lucide-react";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select";
import s from "../relationships.module.css";
import {
  Button,
  FieldLabel,
  Input,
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
  beneficiary_name: string;
  title: string;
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
      {text !== null && <p className={s.letterBody}>{text}</p>}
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
  const [view, setView] = useState("compose");
  const [sealOpen, setSealOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [beneficiaryId, setBeneficiaryId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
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
          if (cancelled) return;
          setEstateId(data.estate?.id ?? "");
          setMessages(data.messages || []);
          setBeneficiaries(data.beneficiaries || []);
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

  const recipients = beneficiaries.filter(b => b.status === "accepted" || b.status === "invited");
  const recipient = recipients.find(b => b.id === beneficiaryId);
  const selected = messages.find(m => m.id === view);

  function changeView(id: string) {
    setView(id);
    requestAnimationFrame(() => {
      const panel = document.getElementById("letter-panel");
      panel?.focus({ preventScroll: true });
      panel?.scrollIntoView({ block: "nearest" });
    });
  }

  const saveLetter = async (status: "draft" | "sealed") => {
    if (!recipient || saving) return;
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
    const result = await res?.json().catch(() => null);
    setSaving(false);
    setSealOpen(false);
    if (!res?.ok || !result?.message?.id) {
      toast({ kind: "error", title: "Could not save message", description: "Review the letter and try again." });
      return;
    }
    setView(result.message.id);
    setBeneficiaryId("");
    setTitle("");
    setBody("");
    setAttachment(null);
    toast({ kind: "success", title: "Encrypted legacy message saved" });
    load();
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!recipient || saving) return;
    const button = (event.nativeEvent as SubmitEvent).submitter;
    if (button instanceof HTMLButtonElement && button.value === "sealed") setSealOpen(true);
    else void saveLetter("draft");
  }

  const toggleStatus = async (id: string, next: "draft" | "sealed" | "revoked") => {
    const res = await fetch(`/api/legacy-messages/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) throw new Error();
    toast({ kind: "success", title: `Message marked ${next}` });
    load();
  };

  const deleteMessage = async (id: string) => {
    const res = await fetch(`/api/legacy-messages/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error();
    setView("compose");
    toast({ kind: "success", title: "Legacy message deleted" });
    load();
  };

  if (loading) return <RouteLoader />;
  if (failed) return <Callout tone="danger" role="alert" heading="Could not load your letters">
    <Button type="button" variant="secondary" onClick={load}>Try again</Button>
  </Callout>;

  const unfinished = !!(title || body || attachment || recipient);
  return (
    <div className={s.page}>
      <header className={s.header}>
        <div>
          <p>Private correspondence</p>
          <h1>Legacy Messages</h1>
        </div>
        {selected ? <Button onClick={() => changeView("compose")}><PenLine size={16} aria-hidden />{unfinished ? "Continue writing" : "New letter"}</Button>
          : <a className={s.link} href="#letters"><Mail size={17} aria-hidden />Your letters ({messages.length})</a>}
      </header>
      <div className={s.split}>
        <section id="letter-panel" tabIndex={-1} aria-labelledby="letter-title" className={s.paper}>
          {selected ? <div className={s.read} key={selected.id}>
            <div className={s.row}>
              <StatusPill tone={selected.status === "sealed" ? "emerald" : "zinc"}>{selected.status}</StatusPill>
              <time dateTime={selected.created_at}>{formatDateTime(selected.created_at)}</time>
            </div>
            <h2 id="letter-title">{selected.title}</h2>
            <p>For {selected.beneficiary_name}</p>
            <LetterBody id={selected.id} />
            {selected.attachment_filename && <a className={s.link} href={`/api/legacy-messages/${selected.id}?attachment=1`}>
              <Paperclip size={16} aria-hidden />Download {selected.attachment_filename}
            </a>}
            <div className={s.actions}>
              {selected.status === "draft" && <ConfirmedAction trigger={<Button><Lock size={16} aria-hidden />Seal message</Button>}
                heading={`Seal “${selected.title}” for ${selected.beneficiary_name}?`}
                consequence="The recipient can open this letter after verified access is granted."
                confirmLabel="Seal message" onConfirm={() => toggleStatus(selected.id, "sealed")} />}
              <ConfirmedAction trigger={<Button variant="ghost" className="text-danger"><Trash2 size={16} aria-hidden />Delete letter</Button>}
                heading={`Delete “${selected.title}”?`} consequence="The letter and its attached file will be permanently removed."
                confirmLabel="Delete letter" onConfirm={() => deleteMessage(selected.id)} />
            </div>
          </div> : <>
            <div className={s.row}>
              <h2 id="letter-title">Write a letter</h2>
              <Mail size={28} strokeWidth={1.3} className="text-accent" aria-hidden />
            </div>
            <p>{recipient ? `What would you want ${recipient.full_name.split(" ")[0]} to remember?` : "Share a memory, a family tradition or a few words of guidance."}</p>
            {!recipients.length ? <Link className={s.link} href="/dashboard/beneficiaries#invite-beneficiary">Invite a beneficiary to get started <ArrowRight size={16} /></Link> :
            <form onSubmit={submit}>
              <fieldset disabled={saving}>
                <div className={s.fields}>
                  <div>
                    <FieldLabel htmlFor="recipient">Recipient</FieldLabel>
                    <Select value={beneficiaryId} onValueChange={setBeneficiaryId} disabled={saving}>
                      <SelectTrigger id="recipient"><SelectValue placeholder="Choose a beneficiary" /></SelectTrigger>
                      <SelectContent className="de-glass max-w-[calc(100vw-1.5rem)] [overflow-wrap:anywhere]">
                        {recipients.map(b => <SelectItem key={b.id} value={b.id}>{b.full_name} · {b.relationship}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="mTitle">Letter title</FieldLabel>
                    <Input id="mTitle" required minLength={2} maxLength={160} value={title} onChange={e => setTitle(e.target.value)} placeholder="Our summers by the lake" />
                  </div>
                </div>
                <div>
                  <FieldLabel htmlFor="mBody">Your message</FieldLabel>
                  <Textarea id="mBody" required minLength={5} maxLength={20000} rows={7}
                    aria-describedby="letter-privacy" value={body} onChange={e => setBody(e.target.value)}
                    placeholder="I still remember the day…" />
                  <p className={s.hint} id="letter-privacy">Leave out passwords and recovery phrases.</p>
                </div>
                <div className={s.attachment}>
                  {attachment ? <>
                    <span>{attachment.name}</span>
                    <Button type="button" variant="ghost" onClick={() => setAttachment(null)}>Remove file</Button>
                  </> : <label className={s.link}>
                    <Paperclip size={16} aria-hidden />Attach a file (fictional records only)
                    <input className="sr-only" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt"
                      onChange={e => setAttachment(e.target.files?.[0] ?? null)} />
                  </label>}
                </div>
                <div className={s.actions}>
                  <Button type="submit" value="draft" variant="secondary" disabled={!recipient}>Save encrypted draft</Button>
                  <Button type="submit" value="sealed" disabled={!recipient}><Lock size={16} aria-hidden />Seal this message</Button>
                </div>
              </fieldset>
            </form>}
          </>}
        </section>
        <aside>
          <section id="letters" className={s.collection} aria-labelledby="letters-heading">
            <div className={s.row}><h2 id="letters-heading">Your letters</h2><span>{messages.length}</span></div>
            {messages.length ? <ul>{messages.map(m =>
              <li key={m.id} className="de-entry"><button type="button" disabled={saving} aria-pressed={selected?.id === m.id} onClick={() => changeView(m.id)}>
                <span className={s.row}><span>For {m.beneficiary_name}</span>
                  <StatusPill tone={m.status === "sealed" ? "emerald" : "zinc"}>{m.status}</StatusPill>
                </span>
                <strong>{m.title}</strong>
                <span className={s.row}><time dateTime={m.created_at}>{formatDateTime(m.created_at)}</time>{m.attachment_filename && <Paperclip size={15} aria-label="Attachment" />}</span>
              </button></li>
            )}</ul> : <p>Your drafts and sealed letters will appear here.</p>}
          </section>
          <section className={s.guide + " de-glass"}>
            <Lock size={19} aria-hidden className="text-accent" />
            <h2>When can they read it?</h2>
            <p>Drafts stay private. Sealing a letter doesn’t send it. Your recipient can read it only after verified access is granted.</p>
          </section>
        </aside>
      </div>
      <AlertDialog open={sealOpen} onOpenChange={setSealOpen} heading={`Seal “${title}” for ${recipient?.full_name}?`}
        description="The letter will be encrypted. The recipient can open it after verified access is granted."
        confirmLabel="Seal this message" onConfirm={() => { void saveLetter("sealed"); }} busy={saving} />
    </div>
  );
}
