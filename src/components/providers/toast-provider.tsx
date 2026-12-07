"use client";

import React, { createContext, useContext, useState } from "react";
import { Toaster, toast as notify } from "sonner";
import "./toast.css";

interface ToastItem {
  kind: "success" | "error" | "info" | "warning";
  title: string;
  description?: string;
  /** Locally authored recovery guidance for failures. */
  recovery?: string;
}

const notifications = {
  toast({ kind, title, description, recovery }: ToastItem) {
    // Existing callers pass raw API failures as descriptions. Never announce those.
    notify[kind](title, {
      description: kind === "error" ? recovery : description,
    });
  },
};

const ToastContext = createContext(notifications);

function NotificationStack() {
  const [focused, setFocused] = useState(false);

  function updateFocus(active: boolean) {
    setFocused(active);
    // Sonner starts each timer when the item mounts. Update existing timers too.
    for (const item of notify.getToasts()) {
      if (!("type" in item) || item.delete) continue;
      const kind = item.type;
      if (kind === "success" || kind === "error" || kind === "info" || kind === "warning") {
        notify[kind](item.title, { id: item.id, duration: active ? Infinity : 4500 });
      }
    }
  }

  return (
    <div
      onFocus={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) updateFocus(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) updateFocus(false);
      }}
    >
      <Toaster
        className="estate-toasts"
        theme="dark"
        position="top-right"
        offset={24}
        mobileOffset={{ top: "max(16px, env(safe-area-inset-top))", left: 16, right: 16 }}
        visibleToasts={3}
        gap={12}
        expand={focused}
        duration={focused ? Infinity : 4500}
        closeButton
        toastOptions={{ closeButtonAriaLabel: "Dismiss notification" }}
      />
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  return (
    <ToastContext.Provider value={notifications}>
      {children}
      <NotificationStack />
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
