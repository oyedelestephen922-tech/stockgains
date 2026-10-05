"use client";
import { cn } from "@/lib/utils";

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", checked ? "bg-primary" : "bg-surface-2 border border-border")}
    >
      <span className={cn("absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-white shadow transition-[left]", checked ? "left-6" : "left-1")} />
    </button>
  );
}
