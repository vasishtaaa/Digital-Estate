import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";

type AvatarStackProps = ComponentPropsWithRef<"ul"> & { people: readonly { id: string; name: string }[]; limit?: number };

export function AvatarStack({ people, limit = 4, className, ...props }: AvatarStackProps) {
  const shown = people.slice(0, Math.max(0, limit));
  const hidden = people.slice(shown.length);

  return (
    <ul aria-label="People" className={cn("flex items-center -space-x-2", className)} {...props}>
      {shown.map((person) => <li key={person.id}><Avatar name={person.name} /></li>)}
      {hidden.length > 0 && (
        <li className="inline-grid size-9 place-items-center rounded-full border-2 border-surface bg-surface-muted font-mono text-xs text-ink">
          <span aria-hidden>+{hidden.length}</span>
          <span className="sr-only">Also includes {hidden.map(({ name }) => name).join(", ")}</span>
        </li>
      )}
    </ul>
  );
}
