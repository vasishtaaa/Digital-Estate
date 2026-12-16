"use client";

import { Analytics } from "@vercel/analytics/next";
import { publicPageviewUrl } from "@/lib/analytics/public-pageviews";

export function PublicAnalytics() {
  return (
    <Analytics beforeSend={(event) => {
      if (event.type !== "pageview") return null;

      const url = publicPageviewUrl(event.url, window.location.origin, window.location.pathname);
      return url === null ? null : { ...event, url };
    }} />
  );
}
