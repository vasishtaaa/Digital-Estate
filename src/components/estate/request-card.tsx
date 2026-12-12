import type { ReactNode } from "react";
import { StatusPill } from "@/components/ui/status-pill";
import { Stepper } from "@/components/ui/stepper";
import { RelativeTime } from "@/components/ui/relative-time";
import { QuorumMeter } from "./quorum-meter";
import type { AccessRequestStatus } from "@/types/database";

const steps = [
  { id: "submitted", label: "Submitted" }, { id: "evidence", label: "Evidence" },
  { id: "verification", label: "Verification" }, { id: "waiting", label: "Waiting" },
  { id: "granted", label: "Granted" },
];
const progress = {
  submitted: 0, additional_evidence_required: 1, awaiting_verification: 2, under_review: 2,
  approved: 3, access_granted: 4, rejected: -1, cancelled: -1, expired: -1, revoked: -1,
};

export function RequestCard({ heading, status, submitted, approvals, required, waitingEndsAt, waitingHours, now, children, actions }: {
  heading: string; status: AccessRequestStatus; submitted: string; approvals: number; required: number;
  waitingEndsAt?: string | null; waitingHours?: number; now: number; children?: ReactNode; actions?: ReactNode;
}) {
  const stage = progress[status] ?? -1;
  const tone = stage < 0 ? "rose" : stage === 4 ? "emerald" : "amber";

  return (
    <article className="space-y-4 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-serif text-xl font-semibold">{heading}</h2>
          <p className="text-sm text-ink-muted">Submitted <RelativeTime date={submitted} now={now} /></p>
        </div>
        <StatusPill tone={tone}>{status.replaceAll("_", " ")}</StatusPill>
      </div>
      {stage >= 0 && <Stepper className="grid sm:grid-cols-5" aria-label="Access request stages" steps={steps} current={stage} />}
      <QuorumMeter approvals={approvals} required={required} waitingEndsAt={status === "approved" ? waitingEndsAt : undefined} waitingHours={waitingHours} now={now} />
      {children && <div className="space-y-3 border-t border-line pt-4">{children}</div>}
      {actions && <div className="space-y-3 border-t border-line pt-4">{actions}</div>}
    </article>
  );
}
