import type { ComponentProps } from "react";
import { BadgeCheck, Circle, CircleAlert, Clock, Info } from "lucide-react";
import { Badge, type BadgeTone } from "./badge";

const stateIcons = { emerald: BadgeCheck, amber: Clock, rose: CircleAlert, sky: Info, zinc: Circle };

export function StatusPill({ tone = "zinc", children, ...props }: ComponentProps<typeof Badge> & { tone?: BadgeTone }) {
  const Icon = stateIcons[tone];
  return <Badge tone={tone} {...props}><Icon aria-hidden className="size-3.5 shrink-0" />{children}</Badge>;
}
