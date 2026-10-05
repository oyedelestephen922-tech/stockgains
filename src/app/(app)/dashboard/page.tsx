"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useGainStore } from "@/store/gain-store";
import { useAuth } from "@/store/auth-provider";
import { analyticsService, isOpen } from "@/services";
import { PageHeader, StatCard, StatGridSkeleton, ListSkeleton } from "@/components/layout/page";
import { CountUp } from "@/components/feedback/count-up";
import { GainsChart } from "@/components/charts/gains-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/feedback/states";
import { ProgressBar, StatusBadge, StockAvatar, Change } from "@/components/gain/bits";
import { progressToTarget, distanceToTarget } from "@/lib/gain-math";
import { cn, formatPercent, formatSignedUSD, formatUSD, timeAgo } from "@/lib/utils";
import { Segmented } from "@/components/ui/segmented";
import { GainEngine } from "@/components/gain/gain-engine";

export default function DashboardPage() {
  const { ready, summary, orders, stocks, activity } = useGainStore();
  const { user } = useAuth();
  const stats = useMemo(() => analyticsService.gainStats(orders), [orders]);
  const [range, setRange] = useState<"30" | "90">("30");
  const [now, setNow] = useState(0);
  useEffect(() => setNow(Date.now()), []);
  const history = useMemo(() => {
    const cutoff = new Date(now - Number(range) * 86400000).toISOString().slice(0, 10);
    return stats.history.filter((h) => h.date >= cutoff);
  }, [stats.history, range, now]);
  const open = orders.filter(isOpen);
  const held = stocks.filter((s) => s.position);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title={user.isGuest ? "Welcome to Stock Gains" : "Welcome back"}
        subtitle={user.isGuest ? "You're looking at a live preview with sample data. Connect a wallet to make it yours." : `Wallet ${user.displayName}: your targets, your orders, your gains.`}
        action={<Link href="/gain-orders/new" className={buttonVariants()}><Plus className="h-4 w-4" />Set a gain</Link>}
      />

      <GainEngine />

      {!ready ? <StatGridSkeleton /> : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
          <StatCard label="Total position" value={<CountUp value={summary.totalPosition} format={formatUSD} />} />
          <StatCard label="Active gain orders" value={<CountUp value={summary.activeOrders} format={(n) => Math.round(n).toString()} />} />
          <StatCard label="Realized gains" accent value={<CountUp value={summary.realizedGains} format={formatSignedUSD} />} />
          <StatCard label="Potential gains" value={<CountUp value={summary.potentialGains} format={formatSignedUSD} />} hint="If every open target is reached" />
          <StatCard label="Today's gains" value={<CountUp value={summary.todaysGains} format={formatSignedUSD} />} />
          <StatCard label="Gain rate" value={<CountUp value={summary.gainRate} format={(n) => `${n.toFixed(0)}%`} />} hint="Triggered vs. finished orders" />
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Captured gains</CardTitle>
            <Segmented size="sm" value={range} onChange={setRange} options={[{ value: "30", label: "30D" }, { value: "90", label: "90D" }]} />
          </CardHeader>
          <CardContent>
            {history.length ? <GainsChart data={history} /> : <p className="py-16 text-center text-sm text-muted">No gains taken in this period yet.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Closest to target</CardTitle>
            <Link href="/gain-orders" className="text-xs font-semibold text-primary">All orders</Link>
          </CardHeader>
          {!ready ? <ListSkeleton rows={4} /> : open.length === 0 ? (
            <EmptyState title="No active gain orders" body="Pick a stock and set a target to start." action={{ label: "Set a gain", href: "/gain-orders/new" }} />
          ) : (
            <ul className="space-y-1 p-3">
              {[...open]
                .map((o) => ({ o, price: stocks.find((s) => s.id === o.stockId)?.price ?? o.entryPrice }))
                .sort((a, b) => distanceToTarget(a.price, a.o.targetPrice) - distanceToTarget(b.price, b.o.targetPrice))
                .slice(0, 5)
                .map(({ o, price }) => (
                  <li key={o.id}>
                    <Link href={`/gain-orders/${o.id}`} className="block rounded-xl p-3 hover:bg-surface-2/60">
                      <div className="flex items-center gap-3">
                        <StockAvatar stock={{ symbol: o.symbol }} size={34} />
                        <div className="flex-1">
                          <p className="text-sm font-semibold">{o.symbol}</p>
                          <p className="text-xs text-muted tabular">{formatUSD(price)} → {formatUSD(o.targetPrice)}</p>
                        </div>
                        <StatusBadge status={o.status} />
                      </div>
                      <div className="mt-2.5"><ProgressBar value={progressToTarget(o.entryPrice, price, o.targetPrice)} /></div>
                      <p className="mt-1 text-right text-[11px] text-muted tabular">{formatPercent(distanceToTarget(price, o.targetPrice))} to go</p>
                    </Link>
                  </li>
                ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>My stocks</CardTitle><Link href="/stocks" className="text-xs font-semibold text-primary">Discover</Link></CardHeader>
          {!ready ? <ListSkeleton /> : (
            <ul className="divide-y divide-border/60 px-2 pb-2">
              {held.map((s) => (
                <li key={s.id}>
                  <Link href={`/stocks/${s.symbol}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-surface-2/50">
                    <StockAvatar stock={s} size={38} />
                    <div className="flex-1">
                      <p className="font-semibold">{s.symbol}</p>
                      <p className="text-xs text-muted">{s.position!.shares} shares</p>
                    </div>
                    <div className="hidden text-right sm:block">
                      <p className="text-xs text-muted">Gain order</p>
                      <p className={cn("text-sm font-semibold", s.activeOrder ? "text-primary" : "text-muted")}>{s.activeOrder ? formatUSD(s.activeOrder.targetPrice) : "None set"}</p>
                    </div>
                    <div className="w-28 text-right">
                      <p className="font-semibold tabular">{formatUSD(s.position!.shares * s.price)}</p>
                      <Change value={s.changePercent} className="text-xs" />
                    </div>
                  </Link>
                </li>
              ))}
              {held.length === 0 && <EmptyState title="No stocks yet" body="Choose a stock and set your gain — we'll open the position for you." action={{ label: "Find a stock", href: "/stocks" }} />}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent activity</CardTitle><Link href="/activity" className="text-xs font-semibold text-primary">View all</Link></CardHeader>
          <ul className="space-y-3 p-5 pt-4">
            {activity.slice(0, 6).map((a) => (
              <li key={a.id} className="flex gap-3 text-sm">
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", a.kind === "gain_triggered" ? "bg-primary" : "bg-muted/50")} />
                <div className="min-w-0"><p className="leading-snug">{a.message}</p><p className="text-xs text-muted">{timeAgo(a.createdAt)}</p></div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
