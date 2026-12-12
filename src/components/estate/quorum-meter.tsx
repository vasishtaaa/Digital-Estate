"use client";

import { useEffect, useState } from "react";
import { Progress } from "@/components/ui/progress";
import { Seal } from "@/components/ui/seal";
import { RelativeTime } from "@/components/ui/relative-time";

export function QuorumMeter({ approvals, required, waitingEndsAt, waitingHours, now }: {
  approvals: number;
  required: number;
  waitingEndsAt?: string | null;
  waitingHours?: number;
  now: number;
}) {
  const [tick, setTick] = useState(now);
  const ends = Date.parse(waitingEndsAt ?? "");
  const remaining = Math.max(0, Math.ceil((ends - Math.max(tick, now)) / 1000));
  const total = (waitingHours ?? 0) * 3600;

  useEffect(() => {
    if (!Number.isFinite(ends) || ends <= now) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setTick(current);
      if (current >= ends) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [ends, now]);

  return (
    <section aria-label="Verification approvals" className="space-y-2">
      <p className="text-sm font-semibold tabular-nums">{approvals} of {required} approvals</p>
      <div className="flex flex-wrap gap-1" aria-hidden>
        {Array.from({ length: Math.min(25, Math.max(0, required)) }, (_, index) => (
          <Seal key={index} state={index < approvals ? "sealed" : "pending"} className="size-7 text-[11px] [&>svg]:size-2" decorative />
        ))}
      </div>
      {waitingEndsAt && Number.isFinite(ends) && (
        <div className="space-y-1.5">
          <p className="text-sm text-ink-muted">
            {remaining ? <>Waiting period ends <RelativeTime date={waitingEndsAt} now={Math.max(tick, now)} /></> : "Waiting period complete"}
          </p>
          {remaining > 0 && (
            <p className="font-mono text-lg tabular-nums" aria-label={`${Math.floor(remaining / 3600)} hours and ${Math.floor((remaining % 3600) / 60)} minutes remaining`}>
              {Math.floor(remaining / 3600).toString().padStart(2, "0")}:{Math.floor((remaining % 3600) / 60).toString().padStart(2, "0")}:{(remaining % 60).toString().padStart(2, "0")}
            </p>
          )}
          {total > 0 && <Progress aria-label="Waiting period elapsed" max={total} value={Math.max(0, total - remaining)} />}
        </div>
      )}
    </section>
  );
}
