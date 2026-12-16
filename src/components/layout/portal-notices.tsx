"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export interface PortalNotice {
  title: string;
  isRead: boolean;
  date: string;
}

const noticeDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export function PortalNotices({ notices, unread }: { notices: readonly PortalNotice[]; unread: number }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <IconButton type="button" className="relative" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
          <Bell aria-hidden className="size-5" />
          {unread > 0 && <span aria-hidden className="absolute right-0 top-0 rounded-full bg-accent px-1.5 text-[11px] font-semibold tabular-nums text-on-accent">{unread > 99 ? "99+" : unread}</span>}
        </IconButton>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Recent notifications" className="w-80 p-4">
        <p className="font-semibold">Notifications</p>
        {notices.length > 0 ? (
          <ul className="mt-2 divide-y divide-line">
            {notices.map((notice, index) => (
              <li className="flex items-start justify-between gap-3 py-2 text-sm" key={`${notice.date}-${index}`}>
                <span className={notice.isRead ? "text-ink-muted" : "font-semibold text-ink"}>
                  {!notice.isRead && <span className="sr-only">Unread. </span>}
                  {notice.title}
                </span>
                <time dateTime={notice.date} className="shrink-0 text-xs tabular-nums text-ink-muted">
                  {noticeDate.format(new Date(notice.date))}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-3 text-sm text-ink-muted">You have no notifications yet.</p>
        )}
        <PopoverClose asChild>
          <Link className="inline-flex min-h-11 items-center font-medium text-accent underline-offset-4 hover:underline" href="/dashboard/notifications">View all notifications</Link>
        </PopoverClose>
      </PopoverContent>
    </Popover>
  );
}
