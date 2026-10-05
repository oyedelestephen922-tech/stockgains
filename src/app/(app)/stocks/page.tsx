"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useGainStore } from "@/store/gain-store";
import { stockService } from "@/services";
import { GAIN_PRESETS, targetFromPercent } from "@/lib/gain-math";
import { PageHeader, ListSkeleton } from "@/components/layout/page";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Change, StockAvatar } from "@/components/gain/bits";
import { Sparkline } from "@/components/charts/sparkline";
import { cn, formatUSD } from "@/lib/utils";

export default function StocksPage() {
  const { stocks, ready } = useGainStore();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "mine" | "orders">("all");
  const [sector, setSector] = useState("All");
  const sectors = ["All", ...Array.from(new Set(stocks.map((s) => s.sector)))];

  const list = useMemo(() => {
    let l = stockService.search(stocks, q);
    if (filter === "mine") l = l.filter((s) => s.position);
    if (filter === "orders") l = l.filter((s) => s.activeOrder);
    if (sector !== "All") l = l.filter((s) => s.sector === sector);
    return l;
  }, [stocks, q, filter, sector]);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Stocks" subtitle={`Prices from ${stockService.source.name}${stockService.source.simulated ? " (simulated)" : ""}.`} />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="flex h-11 flex-1 items-center gap-2 rounded-full border border-border bg-surface px-4 focus-within:border-primary">
          <Search className="h-4 w-4 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ticker or company" className="w-full bg-transparent text-sm focus:outline-none" aria-label="Search stocks" />
        </label>
        <Segmented value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "mine", label: "My stocks" }, { value: "orders", label: "With gain order" }]} />
      </div>
      <div className="scrollbar-none mb-5 flex gap-2 overflow-x-auto">
        {sectors.map((s) => (
          <button key={s} onClick={() => setSector(s)} className={cn("whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold", sector === s ? "border-fg bg-fg text-bg" : "border-border text-muted hover:text-fg")}>{s}</button>
        ))}
      </div>

      <Card>
        {!ready ? <ListSkeleton rows={8} /> : (
          <ul className="divide-y divide-border/60">
            {list.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
                <Link href={`/stocks/${s.symbol}`} className="flex min-w-[180px] flex-1 items-center gap-3">
                  <StockAvatar stock={s} size={42} />
                  <div className="min-w-0">
                    <p className="font-semibold">{s.symbol}</p>
                    <p className="truncate text-xs text-muted">{s.name}</p>
                  </div>
                </Link>
                <div className="hidden md:block"><Sparkline symbol={s.symbol} /></div>
                <div className="w-24 text-right">
                  <p className="font-semibold tabular">{formatUSD(s.price)}</p>
                  <Change value={s.changePercent} className="text-xs" />
                </div>
                <div className="hidden w-28 text-right text-xs lg:block">
                  <p className="text-muted">Your position</p>
                  <p className="font-semibold">{s.position ? `${s.position.shares} shares` : "None"}</p>
                </div>
                <div className="w-full sm:w-auto">
                  {s.activeOrder ? (
                    <Link href={`/gain-orders/${s.activeOrder.id}`} className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">
                      <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary" />Gain order at {formatUSD(s.activeOrder.targetPrice)}
                    </Link>
                  ) : (
                    <div className="flex gap-1.5">
                      {GAIN_PRESETS.slice(0, 3).map((p) => (
                        <Link key={p} href={`/gain-orders/new?symbol=${s.symbol}`} title={`Target ${formatUSD(targetFromPercent(s.price, p))}`} className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold hover:border-primary hover:text-primary">+{p}%</Link>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
            {list.length === 0 && <li className="py-14 text-center text-sm text-muted">No stocks match these filters.</li>}
          </ul>
        )}
      </Card>
    </div>
  );
}
