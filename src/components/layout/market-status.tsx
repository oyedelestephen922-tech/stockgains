"use client";
// NYSE open/closed indicator: regular session Mon–Fri, 9:30–16:00 New York time.
// (Exchange holidays aren't included; connect a market-calendar API for those.)
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

function nyseOpen(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "numeric", hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = get("weekday");
  const mins = (Number(get("hour")) % 24) * 60 + Number(get("minute"));
  return !["Sat", "Sun"].includes(day) && mins >= 570 && mins < 960;
}

export function MarketStatus({ className }: { className?: string }) {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    const tick = () => setOpen(nyseOpen());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);
  if (open === null) return null;
  return (
    <span
      className={cn("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-2.5 py-1 text-[11px] font-bold tracking-wide", className)}
      title={open ? "NYSE regular session is open" : "NYSE is closed. Tokenized stocks can still trade on-chain."}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", open ? "animate-pulse-dot bg-primary" : "bg-muted")} />
      NYSE {open ? "open" : "closed"}
    </span>
  );
}
