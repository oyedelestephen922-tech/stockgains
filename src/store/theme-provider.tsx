"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ThemePreference } from "@/lib/types";

export const THEME_KEY = "gs:theme";

const ThemeCtx = createContext<{ theme: ThemePreference; setTheme: (t: ThemePreference) => void; toggle: () => void } | null>(null);

/** Inline script run before paint so there's no flash of the wrong theme. */
export const themeInitScript = `(function(){try{var t=localStorage.getItem('${THEME_KEY}')||'dark';document.documentElement.classList.toggle('dark',t==='dark');document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.classList.add('dark')}})();`;

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>("dark");

  useEffect(() => {
    const stored = (localStorage.getItem(THEME_KEY) as ThemePreference | null) ?? "dark";
    setThemeState(stored);
  }, []);

  const setTheme = useCallback((t: ThemePreference) => {
    setThemeState(t);
    try { localStorage.setItem(THEME_KEY, t); } catch {}
    const root = document.documentElement;
    root.classList.add("theme-switching");
    root.classList.toggle("dark", t === "dark");
    root.style.colorScheme = t;
    window.setTimeout(() => root.classList.remove("theme-switching"), 350);
  }, []);

  const toggle = useCallback(() => setTheme(theme === "dark" ? "light" : "dark"), [theme, setTheme]);

  return <ThemeCtx.Provider value={{ theme, setTheme, toggle }}>{children}</ThemeCtx.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeCtx);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
