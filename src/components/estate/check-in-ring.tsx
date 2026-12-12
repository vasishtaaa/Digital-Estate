import type { ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { RelativeTime } from "@/components/ui/relative-time";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import type { CheckinStatus } from "@/types/database";

const dayMs = 86_400_000;

export function CheckInRing({ dueAt, intervalDays, graceEndsAt, status, now, action }: {
  dueAt?: string | null;
  intervalDays?: number;
  graceEndsAt?: string | null;
  status?: CheckinStatus;
  now: number;
  action?: ReactNode;
}) {
  const daysRemaining = Math.ceil((Date.parse(dueAt ?? "") - now) / dayMs);
  const scheduled = Number.isFinite(daysRemaining) && status !== "paused";
  const capacity = Math.max(1, intervalDays ?? 1);
  const fraction = scheduled ? Math.max(0, Math.min(daysRemaining / capacity, 1)) : 0;
  const inGrace = status === "overdue" && !!graceEndsAt;
  const overdue = status === "verification_triggered" || status === "grace_expired" || (scheduled && daysRemaining < 0);
  const near = scheduled && daysRemaining <= 3;
  const tone = inGrace ? "amber" : overdue ? "rose" : near ? "amber" : scheduled ? "emerald" : "zinc";
  const label = inGrace ? "In grace period" : overdue ? "Overdue" : near ? "Due soon" : scheduled ? "On schedule" : "Unscheduled";
  const ringColor = { emerald: "text-accent", amber: "text-brass", rose: "text-danger", zinc: "text-ink-muted" };

  return (
    <section aria-label="Safety check-in" className="space-y-4 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="font-serif text-2xl font-semibold">Safety check-in</h2>
        <StatusPill tone={tone}>{label}</StatusPill>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative grid size-28 shrink-0 place-items-center">
          <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r="53" fill="none" stroke="var(--line)" strokeWidth="6" />
            <circle
              cx="60" cy="60" r="53" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - fraction}
              fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round"
              className={cn("motion-safe:transition-[stroke-dashoffset] motion-safe:duration-[var(--dur-3)]", ringColor[tone])}
            />
          </svg>
          <div className="relative text-center">
            <span className="block font-serif text-4xl font-semibold leading-none tabular-nums">{scheduled ? Math.abs(daysRemaining) : "–"}</span>
            <span className="text-xs text-ink-muted">{scheduled ? daysRemaining < 0 ? "days since due" : "days until due" : "No deadline"}</span>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          {dueAt && scheduled && <p className="text-sm text-ink-muted">Check-in due <RelativeTime date={dueAt} now={now} /></p>}
          {graceEndsAt && inGrace && <p className="text-sm text-ink-muted">Grace period ends <RelativeTime date={graceEndsAt} now={now} /></p>}
          {!scheduled && <p className="text-sm text-ink-muted">Set a schedule to receive safety check-in reminders.</p>}
          {action ?? (scheduled && !overdue && <p className="flex items-center gap-1 text-sm text-ink-muted"><CircleCheck aria-hidden className="size-4 text-accent" />Vault sealed</p>)}
        </div>
      </div>
    </section>
  );
}
