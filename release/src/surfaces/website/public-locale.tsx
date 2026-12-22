"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getStoredLocale, setStoredLocale, type Locale } from "@/shared/i18n";

export type PublicLocaleMode = "bilingual" | "en-only";

interface PublicLocaleContextValue {
  locale: Locale;
  mode: PublicLocaleMode;
  canToggle: boolean;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
}

const LOCALE_EVENT = "ai-service:locale-change";

const PublicLocaleContext = createContext<PublicLocaleContextValue | null>(null);

function readUrlLocale(): Locale | null {
  if (typeof window === "undefined") return null;
  const lang = new URLSearchParams(window.location.search).get("lang");
  if (lang === "zh" || lang === "en") return lang;
  return null;
}

export function PublicLocaleProvider({
  mode = "bilingual",
  children,
}: {
  mode?: PublicLocaleMode;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    if (mode === "en-only") {
      setLocaleState("en");
      document.documentElement.lang = "en";
      return;
    }

    const fromUrl = readUrlLocale();
    const initial = fromUrl ?? getStoredLocale();
    if (fromUrl) {
      setStoredLocale(fromUrl);
    }
    setLocaleState(initial);
    document.documentElement.lang = initial === "zh" ? "zh-CN" : "en";

    function handleSync() {
      const stored = getStoredLocale();
      setLocaleState(stored);
      document.documentElement.lang = stored === "zh" ? "zh-CN" : "en";
    }

    window.addEventListener("storage", handleSync);
    window.addEventListener(LOCALE_EVENT, handleSync);
    return () => {
      window.removeEventListener("storage", handleSync);
      window.removeEventListener(LOCALE_EVENT, handleSync);
    };
  }, [mode]);

  const setLocale = useCallback(
    (next: Locale) => {
      if (mode === "en-only") return;
      setLocaleState(next);
      setStoredLocale(next);
      document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
      window.dispatchEvent(new Event(LOCALE_EVENT));
    },
    [mode],
  );

  const toggleLocale = useCallback(() => {
    if (mode === "en-only") return;
    setLocale(locale === "en" ? "zh" : "en");
  }, [locale, mode, setLocale]);

  const effectiveLocale: Locale = mode === "en-only" ? "en" : locale;

  return (
    <PublicLocaleContext.Provider
      value={{
        locale: effectiveLocale,
        mode,
        canToggle: mode === "bilingual",
        setLocale,
        toggleLocale,
      }}
    >
      {children}
    </PublicLocaleContext.Provider>
  );
}

export function usePublicLocale(): PublicLocaleContextValue {
  const ctx = useContext(PublicLocaleContext);
  if (ctx) return ctx;
  return {
    locale: "en",
    mode: "bilingual",
    canToggle: false,
    setLocale: () => {},
    toggleLocale: () => {},
  };
}
