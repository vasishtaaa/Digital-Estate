import type { ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { Deadline } from "@/components/ui/deadline";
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
  const inGrace = status === "overdue" && !!graceEndsAt;
  const deadline = inGrace ? graceEndsAt : dueAt;
  const delta = Date.parse(deadline ?? "") - now;
  const scheduled = Number.isFinite(delta) && status !== "paused";
  const magnitude = Math.abs(delta);
  const unit = magnitude >= dayMs ? "day" : magnitude >= 3_600_000 ? "hour" : "minute";
  const count = Math.floor(magnitude / (unit === "day" ? dayMs : unit === "hour" ? 3_600_000 : 60_000));
  const suffix = delta < 0 ? "past" : "left";
  const caption = count === 0 ? `minute ${suffix}` : `${unit}${count === 1 ? "" : "s"} ${suffix}`;
  const capacity = Math.max(1, intervalDays ?? 1);
  const fraction = scheduled ? Math.max(0, Math.min(delta / (dayMs * capacity), 1)) : 0;
  const overdue = (status === "overdue" && !inGrace) || status === "verification_triggered" || status === "grace_expired" || (scheduled && delta < 0);
  const near = scheduled && delta <= 3 * dayMs;
  const tone = inGrace ? "amber" : overdue ? "rose" : near ? "amber" : scheduled ? "emerald" : "zinc";
  const label = inGrace ? "In grace period" : overdue ? "Overdue" : near ? "Due soon" : scheduled ? "On schedule" : "Unscheduled";
  const ringColor = { emerald: "text-accent", amber: "text-brass", rose: "text-danger", zinc: "text-ink-muted" };

  return (
    <section aria-label="Safety check-in" className="de-priority space-y-4 rounded-(--radius-card) border p-(--space-panel)">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="font-editorial text-3xl">Safety check-in</h2>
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
            <span className="block font-editorial text-4xl font-medium leading-none tabular-nums">{scheduled ? count || "<1" : "–"}</span>
            <span className="text-xs text-ink-muted">{scheduled ? caption : "No deadline"}</span>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          {deadline && scheduled && <p className="text-sm text-ink-muted">{inGrace ? "Grace period ends" : "Check-in due"} <Deadline date={deadline} /></p>}
          {!scheduled && <p className="text-sm text-ink-muted">Set a schedule to receive safety check-in reminders.</p>}
          {action ?? (scheduled && !overdue && <p className="flex items-center gap-1 text-sm text-ink-muted"><CircleCheck aria-hidden className="size-4 text-accent" />Vault sealed</p>)}
        </div>
      </div>
    </section>
  );
}
