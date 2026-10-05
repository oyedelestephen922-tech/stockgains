"use client";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/store/theme-provider";
import { useOptionalGainStore } from "@/store/gain-store";
import { cn } from "@/lib/utils";

/**
 * ☀ Light / 🌙 Dark switch. Saves to this browser instantly and, when signed in,
 * to the user's settings too. `size="icon"` is the compact version for small screens.
 */
export function ThemeToggle({ size = "pill", className }: { size?: "pill" | "icon"; className?: string }) {
  const { theme, setTheme } = useTheme();
  const store = useOptionalGainStore();
  const set = (t: "light" | "dark") => {
    if (store?.settings) void store.updateSettings({ theme: t }).catch(() => setTheme(t));
    else setTheme(t);
  };

  if (size === "icon") {
    return (
      <button
        onClick={() => set(theme === "dark" ? "light" : "dark")}
        className={cn("flex h-10 w-10 items-center justify-center rounded-full border border-border hover:bg-surface", className)}
        aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      >
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
    );
  }
  return (
    <div className={cn("inline-flex rounded-full border border-border bg-surface p-1", className)} role="radiogroup" aria-label="Theme">
      {(["light", "dark"] as const).map((t) => (
        <button
          key={t}
          role="radio"
          aria-checked={theme === t}
          onClick={() => set(t)}
          className={cn("flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors", theme === t ? "bg-fg text-bg" : "text-muted hover:text-fg")}
        >
          {t === "light" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          {t === "light" ? "Light" : "Dark"}
        </button>
      ))}
    </div>
  );
}
