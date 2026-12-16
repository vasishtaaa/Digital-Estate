"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { messages, type Language, type MessageKey } from "@/i18n/messages";

interface AccessibilityContextValue {
  language: Language;
  easyMode: boolean;
  setLanguage: (language: Language) => void;
  setEasyMode: (enabled: boolean) => void;
  t: (key: MessageKey) => string;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (typeof window !== "undefined") window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", listener);
  };
}

function getLanguage(): Language {
  if (typeof window === "undefined") return "en";
  const saved = window.localStorage.getItem("de-language");
  return saved === "te" || saved === "hi" ? saved : "en";
}

function getEasyMode(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("de-easy-mode") === "true";
}

function notify() {
  listeners.forEach((listener) => listener());
}

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const language = useSyncExternalStore<Language>(subscribe, getLanguage, () => "en");
  const easyMode = useSyncExternalStore<boolean>(subscribe, getEasyMode, () => false);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    document.documentElement.classList.toggle("easy-mode", easyMode);
  }, [easyMode]);

  const setLanguage = useCallback((nextLanguage: Language) => {
    window.localStorage.setItem("de-language", nextLanguage);
    document.documentElement.lang = nextLanguage;
    notify();
  }, []);

  const setEasyMode = useCallback((enabled: boolean) => {
    window.localStorage.setItem("de-easy-mode", String(enabled));
    document.documentElement.classList.toggle("easy-mode", enabled);
    notify();
  }, []);

  const t = useCallback(
    (key: MessageKey) => messages[language][key],
    [language]
  );
  const value = useMemo(
    () => ({ language, easyMode, setLanguage, setEasyMode, t }),
    [language, easyMode, setLanguage, setEasyMode, t]
  );

  return (
    <AccessibilityContext.Provider value={value}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (!context) {
    throw new Error("useAccessibility must be used within AccessibilityProvider");
  }
  return context;
}
