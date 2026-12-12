import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { StatusPill } from "@/components/ui/status-pill";
import type { RelationshipStatus } from "@/types/database";

const statuses = {
  invited: { label: "Invited", tone: "amber" },
  accepted: { label: "Accepted", tone: "emerald" },
  declined: { label: "Declined", tone: "zinc" },
  revoked: { label: "Revoked", tone: "rose" },
} as const;

export function PersonCard({ name, relationship, status, detail, actions, children }: {
  name: string; relationship?: string | null; status: RelationshipStatus; detail: ReactNode; actions?: ReactNode; children?: ReactNode;
}) {
  const membership = statuses[status];
  return (
    <article className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <Avatar name={name} decorative />
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-semibold">{name}</h3>
          {relationship && <p className="text-sm text-ink-muted">{relationship}</p>}
        </div>
        {actions}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill tone={membership.tone}>{membership.label}</StatusPill>
        <span className="text-sm text-ink-muted">{detail}</span>
      </div>
      {children}
    </article>
  );
}
