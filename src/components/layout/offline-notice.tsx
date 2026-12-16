"use client";

import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";

function subscribe(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

export function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;
  return (
    <p className="flex items-center gap-2 rounded-lg border border-brass bg-brass-soft px-3 py-2 text-sm text-ink" role="status">
      <WifiOff aria-hidden className="size-4 shrink-0 text-brass" /> You’re offline. Reconnect to save changes.
    </p>
  );
}
