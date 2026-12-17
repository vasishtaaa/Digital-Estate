import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Clock, LockKeyhole, LockKeyholeOpen, ShieldCheck } from "lucide-react";
import { estateStage } from "@/components/estate/estate-status-rail";
import { Deadline } from "@/components/ui/deadline";
import type { CheckinSettings, EstateStatus } from "@/types/database";
import s from "./overview.module.css";

type Props = {
  status: EstateStatus;
  settings: CheckinSettings | null;
  waiting: string | null;
  now: number;
  action: ReactNode;
  hasRequest: boolean;
};

function Countdown({ date, now }: { date: string; now: number }) {
  const [clock, setClock] = useState(now);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const delta = Date.parse(date) - Math.max(now, clock);
  const magnitude = Math.abs(delta);
  const [size, unit] = magnitude >= 86400000 ? [86400000, "day"] as const
    : magnitude >= 3600000 ? [3600000, "hour"] as const : [60000, "minute"] as const;
  const count = Math.floor(magnitude / size);
  return (
    <div className={s.clock}>
      <svg viewBox="0 0 160 160" aria-hidden="true">
        {Array.from({ length: 60 }, (_, i) => (
          <path key={i} transform={`rotate(${i * 6} 80 80)`} d={i % 5 ? "M80 4v6" : "M80 3v11"}
            stroke="currentColor" strokeWidth={i % 5 ? 1.4 : 2} opacity={i % 5 ? .56 : 1} />
        ))}
      </svg>
      <span className="tabular-nums">{count || "<1"}</span>
      <small>{unit}{count > 1 ? "s" : ""} {delta < 0 ? "past" : "left"}</small>
    </div>
  );
}

export function SafetySummary({ status, settings, waiting, now, action, hasRequest }: Props) {
  const paused = status === "active" && settings?.status === "paused";
  const { currentLabel, stage, when, whenLabel } = estateStage({
    status, dueAt: paused ? null : settings?.next_checkin_due_at,
    graceEndsAt: settings?.grace_expires_at, waitingEndsAt: waiting,
  });
  const active = status === "active";
  const locked = status === "locked";
  const released = status === "access_released";
  const reviewing = status === "verification_required";
  const overdue = status === "checkin_overdue" && !settings?.grace_expires_at;
  const Icon = released ? LockKeyholeOpen : reviewing ? ShieldCheck : overdue ? Clock : LockKeyhole;
  const label = active ? "Your vault is sealed" : locked ? "Access restricted" : released ? "Review access" :
    reviewing ? "Access request" : overdue ? "Overdue" : "Your vault remains sealed";
  const date = !locked && when && Number.isFinite(Date.parse(when)) ? when : null;
  return (
    <section id="check-in" aria-label="Safety check-in" className={s.safety + " de-priority"}>
      <div className={s.message}>
        <p className={s.signal}><Icon size={17} aria-hidden />{label}</p>
        <h2>{active ? "Safety check-in" : currentLabel}</h2>
        {date && <p>{whenLabel} <Deadline date={date} /></p>}
        {active && !date && <p>{paused ? "Your check-ins are paused." : "No check-in is scheduled."}</p>}
        {!active && <p>{locked ? "The estate is locked. Access stays restricted." : reviewing && hasRequest
          ? "You can cancel the request before access is released." : released ? stage.description : stage.next}</p>}
        <div className={s.actions}>
          {locked ? <Link href="/dashboard/settings">Review security <ArrowRight size={16} /></Link>
            : paused ? <Link href="/dashboard/checkins">Manage schedule <ArrowRight size={16} /></Link>
            : !released && action}
          {!locked && (released || reviewing || hasRequest) && <Link href="/dashboard/requests">Review requests <ArrowRight size={16} /></Link>}
        </div>
      </div>
      {date && <Countdown date={date} now={now} />}
    </section>
  );
}
