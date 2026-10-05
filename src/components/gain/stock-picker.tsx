"use client";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { Stock } from "@/lib/types";
import { stockService } from "@/services";
import { cn, formatUSD } from "@/lib/utils";
import { Change, StockAvatar } from "./bits";

export function StockPicker({ stocks, selectedId, onSelect }: { stocks: Stock[]; selectedId?: string; onSelect: (s: Stock) => void }) {
  const [q, setQ] = useState("");
  const results = useMemo(() => stockService.search(stocks, q), [stocks, q]);
  return (
    <div>
      <label className="flex h-12 items-center gap-2 rounded-2xl border border-border bg-bg px-4 focus-within:border-primary">
        <Search className="h-4 w-4 text-muted" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ticker or company" className="h-full flex-1 bg-transparent text-sm focus:outline-none" aria-label="Search stocks" />
      </label>
      <ul className="mt-3 max-h-[46vh] space-y-1 overflow-y-auto pr-1">
        {results.map((s) => (
          <li key={s.id}>
            <button
              onClick={() => onSelect(s)}
              className={cn("flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors",
                selectedId === s.id ? "border-primary bg-primary/5" : "border-transparent hover:bg-surface")}
            >
              <StockAvatar stock={s} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{s.symbol}</span>
                <span className="block truncate text-xs text-muted">{s.name}{s.position ? `, you hold ${s.position.shares}` : ""}</span>
              </span>
              <span className="text-right">
                <span className="block font-semibold tabular">{formatUSD(s.price)}</span>
                <Change value={s.changePercent} className="text-xs" />
              </span>
            </button>
          </li>
        ))}
        {!results.length && <li className="py-8 text-center text-sm text-muted">No stocks match “{q}”. Try a ticker like NVDA.</li>}
      </ul>
    </div>
  );
}
