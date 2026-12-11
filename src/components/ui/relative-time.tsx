import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

type RelativeTimeProps = Omit<ComponentPropsWithRef<"time">, "dateTime"> & {
  date: string | Date;
  now: number;
  locale?: string;
};

export function RelativeTime({ date, now, locale = "en", className, ...props }: RelativeTimeProps) {
  const target = new Date(date);
  if (!Number.isFinite(target.getTime())) return <span className={className}>Unavailable</span>;

  const minutes = (target.getTime() - now) / 60000;
  const absolute = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(target) + " UTC";
  const days = Math.abs(minutes) >= 1440;
  const hours = Math.abs(minutes) >= 60;
  const unit = days ? "day" : hours ? "hour" : "minute";
  const count = Math.trunc(minutes / (days ? 1440 : hours ? 60 : 1));
  const relative = Math.abs(minutes) < 1 ? "Just now" : new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(count, unit);

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <time {...props} tabIndex={props.tabIndex ?? 0} dateTime={target.toISOString()} className={cn("font-mono tabular-nums", className)}>
            {relative}
          </time>
        </TooltipTrigger>
        <TooltipContent>{absolute}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
