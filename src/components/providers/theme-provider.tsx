"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { THEME_COOKIE, type Theme } from "@/lib/theme";

const ThemeContext = createContext<{ theme: Theme; setTheme: (theme: Theme, origin?: DOMRect) => void } | null>(null);

export function ThemeProvider({ children, initialTheme }: { children: ReactNode; initialTheme: Theme }) {
  const [theme, setPreference] = useState(initialTheme);
  const transition = useRef<ViewTransition | null>(null);

  const setTheme = useCallback((preference: Theme, origin?: DOMRect) => {
    transition.current?.skipTransition();
    const apply = () => {
      const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
      document.cookie = `${THEME_COOKIE}=${preference}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
      if (preference === "system") document.documentElement.removeAttribute("data-theme");
      else document.documentElement.dataset.theme = preference;
      setPreference(preference);
    };

    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const root = document.documentElement;
      if (origin) {
        const x = origin.left + origin.width / 2;
        const y = origin.top + origin.height / 2;
        const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
        root.style.setProperty("--theme-radius", Math.ceil(radius) + "px");
        root.style.setProperty("--theme-origin", x + "px " + y + "px");
      } else {
        root.style.removeProperty("--theme-origin");
        root.style.removeProperty("--theme-radius");
      }
      const change = document.startViewTransition(() => {
        if (transition.current === change) flushSync(apply);
      });
      transition.current = change;
      void change.finished.finally(() => {
        if (transition.current !== change) return;
        transition.current = null;
        root.style.removeProperty("--theme-origin");
        root.style.removeProperty("--theme-radius");
      });
      return;
    }
    transition.current = null;
    apply();
  }, []);

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("Theme controls require ThemeProvider.");
  return context;
}
