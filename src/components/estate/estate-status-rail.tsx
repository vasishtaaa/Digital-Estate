import type { ReactNode } from "react";
import { Check, Circle } from "lucide-react";
import { Deadline } from "@/components/ui/deadline";
import { Seal } from "@/components/ui/seal";
import { cn } from "@/lib/utils";
import type { EstateStatus } from "@/types/database";

const stages = [
  { key: "active", label: "Active", description: "The vault is sealed.", next: "Keep the next safety check-in on schedule." },
  { key: "missed", label: "Check-in missed", description: "The last safety check-in was missed.", next: "The estate’s check-in rules determine when verification starts." },
  { key: "grace", label: "Grace period", description: "The vault stays sealed during the grace period.", next: "If the check-in is still missed when the grace period ends, trusted verifiers are notified." },
  { key: "verification", label: "Verification", description: "Trusted verifiers are reviewing the request.", next: "The waiting period begins once enough trusted verifiers approve." },
  { key: "waiting", label: "Waiting period", description: "Enough trusted verifiers have approved. The vault stays sealed while the waiting period runs.", next: "Eligible beneficiaries can receive access to the approved items after the waiting period." },
  { key: "released", label: "Access released", description: "Approved beneficiaries can open the items released to them.", next: "Each grant says what they can open and when their access ends." },
] as const;

interface RailProps {
  status: EstateStatus;
  graceEndsAt?: string | null;
  waitingEndsAt?: string | null;
  dueAt?: string | null;
  now: number;
  perspective?: "owner" | "beneficiary" | "verifier";
  action?: ReactNode;
  className?: string;
}

export function estateStage({ status, dueAt, graceEndsAt, waitingEndsAt }: Omit<RailProps, "now">) {
  const index = status === "access_released" ? 5
    : status === "verification_required" ? waitingEndsAt ? 4 : 3
    : status === "checkin_overdue" ? graceEndsAt ? 2 : 1 : 0;
  const stage = stages[index];
  const when = index === 4 ? waitingEndsAt : index === 2 ? graceEndsAt : index < 2 ? dueAt : null;
  const whenLabel = index === 4 ? "Waiting period ends" : index === 2 ? "Grace period ends" : "Check-in due";
  const currentLabel = status === "locked" ? "Locked" : stage.label;

  return { index, stage, when, whenLabel, currentLabel };
}

export function EstateStatusRail({ status, graceEndsAt, waitingEndsAt, dueAt, perspective = "owner", action, className }: RailProps) {
  const { index, stage, when, whenLabel, currentLabel } = estateStage({ status, dueAt, graceEndsAt, waitingEndsAt });

  return (
    <section className={cn("space-y-4 rounded-(--radius-card) border border-line p-(--space-panel)", className)} aria-label="Estate status">
      <div>
        <h2 className="font-editorial text-3xl">{currentLabel}</h2>
        <p className="max-w-[68ch] text-ink-muted">{status === "locked" ? "The estate is locked. Access stays restricted." : stage.description}</p>
      </div>
      {status !== "locked" && <p className="text-sm text-ink-muted">{perspective === "beneficiary" && index === 0 ? "You can see assigned records. Their contents stay sealed." : stage.next}</p>}
      {perspective === "owner" && (index === 3 || index === 4) && <p className="text-sm font-medium text-ink">You can cancel the request until access is released.</p>}
      {when && <p className="text-sm text-ink-muted">{whenLabel} <Deadline date={when} /></p>}
      {perspective === "owner" && status !== "locked" && index < 5 && action}
      <ol role="list" aria-label="Release stages" className="grid gap-1.5 md:grid-cols-6">
        {stages.map(({ key, label }, position) => {
          const current = position === index && status !== "locked";
          const completed = position < index;
          return (
            <li key={key} aria-current={current ? "step" : undefined} className="flex min-w-0 items-center gap-2 border-t border-line py-2 text-sm md:flex-col md:items-start">
              {current ? <Seal state={index === 0 ? "sealed" : index === 5 ? "unsealed" : "pending"} className="size-8" decorative />
                : <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-full", completed ? "bg-accent-soft text-accent" : "bg-surface-muted text-ink-muted")}>
                    {completed ? <Check className="size-4" /> : <Circle className="size-3" />}
                  </span>}
              <span className={current ? "font-semibold text-ink" : "text-ink-muted"}>
                {label}<span className="sr-only"> · {current ? "Current" : completed ? "Completed" : "Upcoming"}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
