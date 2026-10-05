"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useGainStore } from "@/store/gain-store";
import { stockService } from "@/services";
import type { HistoryRange } from "@/services/providers/market-data";
import type { PricePoint } from "@/lib/types";
import { PriceChart } from "@/components/charts/price-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Change, StatusBadge, StockAvatar } from "@/components/gain/bits";
import { FullScreenLoader, EmptyState } from "@/components/feedback/states";
import { GAIN_PRESETS, targetFromPercent, potentialGain } from "@/lib/gain-math";
import { cn, formatSignedUSD, formatUSD } from "@/lib/utils";

export default function StockDetailPage({ params }: { params: { symbol: string } }) {
  const { stockBySymbol, ready, orders } = useGainStore();
  const stock = stockBySymbol(params.symbol);
  const [range, setRange] = useState<HistoryRange>("1D");
  const [history, setHistory] = useState<PricePoint[] | null>(null);

  useEffect(() => {
    setHistory(null);
    stockService.getHistory(params.symbol, range).then(setHistory);
  }, [params.symbol, range]);

  if (!ready) return <FullScreenLoader />;
  if (!stock) return <EmptyState title={`We couldn't find ${params.symbol.toUpperCase()}`} body="Check the ticker or browse the list." action={{ label: "Browse stocks", href: "/stocks" }} />;

  const live = history ? [...history.slice(0, -1), { t: Date.now(), price: stock.price }] : null;
  const pastOrders = orders.filter((o) => o.stockId === stock.id);

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/stocks" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" />Stocks</Link>
      <div className="flex flex-wrap items-center gap-4">
        <StockAvatar stock={stock} size={56} />
        <div className="flex-1">
          <h1 className="text-3xl font-bold">{stock.symbol}</h1>
          <p className="text-sm text-muted">{stock.name}, {stock.sector}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-3xl font-semibold tabular">{formatUSD(stock.price)}</p>
          <Change value={stock.changePercent} />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Price</CardTitle>
            <Segmented size="sm" value={range} onChange={setRange} options={(["1D", "1W", "1M", "3M"] as const).map((r) => ({ value: r, label: r }))} />
          </CardHeader>
          <CardContent>
            {live ? <PriceChart data={live} range={range} target={stock.activeOrder?.targetPrice} entry={stock.activeOrder?.entryPrice} /> : <Skeleton className="h-[280px] w-full" />}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Your position</CardTitle></CardHeader>
            <CardContent>
              {stock.position ? (
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between"><dt className="text-muted">Shares</dt><dd className="font-semibold">{stock.position.shares}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Average cost</dt><dd className="font-semibold tabular">{formatUSD(stock.position.averageCost)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Market value</dt><dd className="font-semibold tabular">{formatUSD(stock.position.shares * stock.price)}</dd></div>
                </dl>
              ) : <p className="text-sm text-muted">You don&apos;t hold {stock.symbol}. Setting a gain opens the position at market first.</p>}
            </CardContent>
          </Card>

          <Card className={cn(stock.activeOrder && "border-primary/40")}>
            <CardHeader><CardTitle>Gain order</CardTitle>{stock.activeOrder && <StatusBadge status={stock.activeOrder.status} />}</CardHeader>
            <CardContent>
              {stock.activeOrder ? (
                <>
                  <p className="font-display text-2xl font-semibold text-primary tabular">{formatUSD(stock.activeOrder.targetPrice)}</p>
                  <p className="mt-1 text-sm text-muted">{stock.activeOrder.amount} shares, potential {formatSignedUSD(potentialGain(stock.activeOrder.amount, stock.activeOrder.entryPrice, stock.activeOrder.targetPrice))}</p>
                  <Link href={`/gain-orders/${stock.activeOrder.id}`} className={cn(buttonVariants({ variant: "outline" }), "mt-4 w-full")}>Manage order</Link>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted">Pick a target to start.</p>
                  <div className="mt-3 grid grid-cols-5 gap-1.5">
                    {GAIN_PRESETS.map((p) => (
                      <Link key={p} href={`/gain-orders/new?symbol=${stock.symbol}`} className="rounded-xl border border-border py-2 text-center text-xs font-semibold hover:border-primary hover:text-primary" title={formatUSD(targetFromPercent(stock.price, p))}>+{p}%</Link>
                    ))}
                  </div>
                  <Link href={`/gain-orders/new?symbol=${stock.symbol}`} className={cn(buttonVariants(), "mt-4 w-full")}>Set your gain</Link>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {pastOrders.length > 0 && (
        <Card className="mt-6">
          <CardHeader><CardTitle>Order history for {stock.symbol}</CardTitle></CardHeader>
          <ul className="divide-y divide-border/60 px-5 pb-3">
            {pastOrders.map((o) => (
              <li key={o.id}>
                <Link href={`/gain-orders/${o.id}`} className="flex items-center justify-between py-3 text-sm hover:text-primary">
                  <span>{o.amount} shares at target {formatUSD(o.targetPrice)}</span>
                  <StatusBadge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
