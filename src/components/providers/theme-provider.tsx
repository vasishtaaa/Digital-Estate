"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { THEME_COOKIE, type Theme } from "@/lib/theme";

const ThemeContext = createContext<{ theme: Theme; setTheme: (theme: Theme) => void } | null>(null);

export function ThemeProvider({ children, initialTheme }: { children: ReactNode; initialTheme: Theme }) {
  const [theme, setPreference] = useState(initialTheme);
  const transition = useRef<ViewTransition | null>(null);

  const setTheme = useCallback((preference: Theme) => {
    transition.current?.skipTransition();
    const apply = () => {
      const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
      document.cookie = `${THEME_COOKIE}=${preference}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
      if (preference === "system") document.documentElement.removeAttribute("data-theme");
      else document.documentElement.dataset.theme = preference;
      setPreference(preference);
    };

    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const change = document.startViewTransition(() => {
        if (transition.current === change) flushSync(apply);
      });
      transition.current = change;
      void change.finished.finally(() => {
        if (transition.current === change) transition.current = null;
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
