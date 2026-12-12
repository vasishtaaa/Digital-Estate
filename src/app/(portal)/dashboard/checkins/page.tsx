"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckInRing } from "@/components/estate/check-in-ring";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { FieldLabel } from "@/components/ui/field-label";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { RadioGroup } from "@/components/ui/radio-group";
import { RelativeTime } from "@/components/ui/relative-time";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Timeline, TimelineItem } from "@/components/ui/timeline";
import type { CheckinHistoryItem, CheckinSettings } from "@/types/database";

const presets = ["7", "15", "30", "60", "90", "custom"] as const;
const options = presets.map((value) => ({ value, label: value === "custom" ? "Custom" : `Every ${value} days` }));
type Draft = { preset: CheckinSettings["interval_preset"]; days: number; grace: number; approvals: number; hours: number };

function draftFrom(settings: CheckinSettings | null): Draft {
  return {
    preset: settings?.interval_preset ?? "30", days: settings?.interval_days ?? 45,
    grace: settings?.grace_period_days ?? 7, approvals: settings?.required_verifier_approvals ?? 2,
    hours: settings?.waiting_period_hours ?? 48,
  };
}

export default function CheckinsPage() {
  const { toast } = useToast();
  const [workspace, setWorkspace] = useState<{ estateId: string; settings: CheckinSettings | null; history: CheckinHistoryItem[]; now: number } | null>(null);
  const [draft, setDraft] = useState<Draft>(draftFrom(null));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"confirm" | "save" | null>(null);
  const [load, setLoad] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/checkins", { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const { estate, settings, history } = await response.json();
      if (!controller.signal.aborted) {
        setWorkspace({ estateId: estate?.id ?? "", settings, history, now: Date.now() });
        setDraft(draftFrom(settings));
        setError("");
      }
    }).catch(() => { if (!controller.signal.aborted) setError("Could not load your check-in schedule."); });
    return () => controller.abort();
  }, [load]);

  async function update(action: "confirm" | "save") {
    if (!workspace?.estateId || busy) return;
    setBusy(action);
    setError("");
    try {
      const response = await fetch("/api/checkins", {
        method: action === "confirm" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          estateId: workspace.estateId,
          ...(action === "save" ? {
            intervalPreset: draft.preset,
            customIntervalDays: draft.preset === "custom" ? draft.days : undefined,
            gracePeriodDays: draft.grace, requiredVerifierApprovals: draft.approvals, waitingPeriodHours: draft.hours,
          } : {}),
        }),
      });
      if (!response.ok) throw new Error();
      toast({ kind: "success", title: action === "confirm" ? "Safety check-in confirmed" : "Check-in rules saved" });
      setLoad((current) => current + 1);
    } catch {
      setError(action === "confirm" ? "Could not confirm your check-in. Try again." : "Could not save your check-in rules. Review the values and try again.");
    } finally {
      setBusy(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void update("save"); }

  const settings = workspace?.settings;
  const original = draftFrom(settings ?? null);
  const dirty = !settings || draft.preset !== original.preset || draft.grace !== original.grace ||
    draft.approvals !== original.approvals || draft.hours !== original.hours ||
    (draft.preset === "custom" && draft.days !== original.days);

  return (
    <div className="space-y-5">
      <PageHeader heading="Safety Check-ins" description="Set your schedule and decide what happens after a missed check-in." />
      {error && <Callout tone="danger" role="alert">{error}{!workspace && <Button type="button" variant="secondary" onClick={() => { setError(""); setLoad((current) => current + 1); }}>Try again</Button>}</Callout>}
      {!workspace && !error && <Skeleton className="h-72" />}
      {workspace && <>
        <CheckInRing dueAt={settings?.next_checkin_due_at} intervalDays={settings?.interval_days}
          graceEndsAt={settings?.grace_expires_at} status={settings?.status} now={workspace.now}
          action={<Button type="button" loading={busy === "confirm"} disabled={!!busy || !workspace.estateId} onClick={() => { void update("confirm"); }}>Confirm I Am Safe Now</Button>}
        />
        <form onSubmit={submit} className="space-y-4">
          <Section aria-labelledby="schedule-rules">
            <h2 id="schedule-rules" className="font-serif text-2xl font-semibold">Check-in and verification rules</h2>
            <RadioGroup legend="How often should we check in?" value={draft.preset} options={options}
              onValueChange={(value) => setDraft((current) => ({ ...current, preset: value as Draft["preset"] }))}
              className="[&>label]:inline-flex [&>label]:mr-3" />
            {draft.preset === "custom" && <div className="max-w-48"><FieldLabel htmlFor="customDays">Custom days</FieldLabel>
              <Input id="customDays" type="number" min={1} max={365} required value={draft.days} onChange={(event) => setDraft((current) => ({ ...current, days: event.target.valueAsNumber || 0 }))} /></div>}
            <div className="grid gap-4 sm:grid-cols-3">
              <div><FieldLabel htmlFor="graceDays">Grace period (days)</FieldLabel><Input id="graceDays" type="number" min={1} max={60} required value={draft.grace}
                onChange={(event) => setDraft((current) => ({ ...current, grace: event.target.valueAsNumber || 0 }))} />
              <p className="mt-2 text-sm text-ink-muted">Verification can start {draft.grace} days after a missed check-in.</p></div>
              <div><FieldLabel htmlFor="quorum">Required approvals</FieldLabel><Input id="quorum" type="number" min={1} max={10} required value={draft.approvals}
                onChange={(event) => setDraft((current) => ({ ...current, approvals: event.target.valueAsNumber || 0 }))} />
              <p className="mt-2 text-sm text-ink-muted">{draft.approvals} trusted {draft.approvals === 1 ? "person must approve" : "people must approve"} before a waiting period begins.</p></div>
              <div><FieldLabel htmlFor="waiting">Waiting period (hours)</FieldLabel><Input id="waiting" type="number" min={0} max={720} required value={draft.hours}
                onChange={(event) => setDraft((current) => ({ ...current, hours: event.target.valueAsNumber || 0 }))} />
              <p className="mt-2 text-sm text-ink-muted">You have {draft.hours} hours after approval to review the request before release.</p></div>
            </div>
          </Section>
          {dirty && <div className="sticky bottom-14 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line-strong bg-surface p-3 lg:bottom-3">
            <p className="text-sm text-ink-muted">You have unsaved check-in rules.</p>
            <Button type="submit" loading={busy === "save"} disabled={!!busy || !workspace.estateId}>Update Check-in Rules</Button>
          </div>}
        </form>
        <Section aria-labelledby="checkin-history">
          <h2 id="checkin-history" className="font-serif text-2xl font-semibold">Check-in history</h2>
          {workspace.history.length > 0 ? <Timeline>
            {workspace.history.map((event) => <TimelineItem key={event.id}>
              <p className="text-sm font-medium capitalize">{event.action.replaceAll("_", " ")}</p>
              <p className="text-sm text-ink-muted">{event.notes}</p>
              <RelativeTime date={event.created_at} now={workspace.now} className="text-xs text-ink-muted" />
            </TimelineItem>)}
          </Timeline> : <p className="text-sm text-ink-muted">Your check-ins will appear here.</p>}
        </Section>
      </>}
    </div>
  );
}
