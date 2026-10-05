"use client";
import Link from "next/link";
import { useMemo } from "react";
import { useGainStore } from "@/store/gain-store";
import { analyticsService } from "@/services";
import { PageHeader, StatCard, StatGridSkeleton } from "@/components/layout/page";
import { CountUp } from "@/components/feedback/count-up";
import { GainsChart } from "@/components/charts/gains-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/feedback/states";
import { StockAvatar } from "@/components/gain/bits";
import { formatDateTime, formatPercent, formatSignedUSD, formatUSD } from "@/lib/utils";

export default function GainsPage() {
  const { orders, ready } = useGainStore();
  const stats = useMemo(() => analyticsService.gainStats(orders), [orders]);
  const taken = useMemo(
    () => orders.filter((o) => o.status === "triggered").sort((a, b) => +new Date(b.triggeredAt!) - +new Date(a.triggeredAt!)),
    [orders]
  );

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="My Gains" subtitle="Profit taken by triggered gain orders. Past results don't predict future ones." />

      {!ready ? <StatGridSkeleton /> : (
        <>
          <div className="rounded-3xl border border-primary/30 bg-primary/[0.06] p-6 sm:p-8">
            <p className="text-sm text-muted">Total realized gains</p>
            <p className="mt-2 font-display text-5xl font-bold text-primary sm:text-6xl"><CountUp value={stats.totalRealized} format={formatSignedUSD} duration={1.2} /></p>
            <p className="mt-2 text-sm text-muted">Captured across {stats.triggeredCount} triggered orders</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard label="Weekly gains" value={<CountUp value={stats.weekly} format={formatSignedUSD} />} hint="Last 7 days" />
            <StatCard label="Monthly gains" value={<CountUp value={stats.monthly} format={formatSignedUSD} />} hint="Last 30 days" />
            <StatCard label="Average gain" value={<CountUp value={stats.average} format={formatSignedUSD} />} hint="Per triggered order" />
            <StatCard label="Largest gain" value={<CountUp value={stats.largest} format={formatSignedUSD} />} />
            <StatCard label="Triggered orders" value={<CountUp value={stats.triggeredCount} format={(n) => Math.round(n).toString()} />} />
          </div>
        </>
      )}

      <Card className="mt-6">
        <CardHeader><CardTitle>Profit taken over time</CardTitle><span className="text-xs text-muted">Bars: daily gains. Line: cumulative.</span></CardHeader>
        <CardContent>{stats.history.length ? <GainsChart data={stats.history} height={300} /> : <p className="py-16 text-center text-sm text-muted">Your captured gains will chart here.</p>}</CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader><CardTitle>Gain history</CardTitle></CardHeader>
        {taken.length === 0 ? (
          <EmptyState title="No gains taken yet" body="When a gain order triggers, the profit shows up here." action={{ label: "Set a gain", href: "/gain-orders/new" }} />
        ) : (
          <ul className="divide-y divide-border/60 px-2 pb-2">
            {taken.map((o) => (
              <li key={o.id}>
                <Link href={`/gain-orders/${o.id}`} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-surface-2/50">
                  <StockAvatar stock={{ symbol: o.symbol }} size={38} />
                  <div className="flex-1">
                    <p className="font-semibold">{o.symbol} <span className="font-normal text-muted">{o.amount} shares</span></p>
                    <p className="text-xs text-muted tabular">{formatUSD(o.entryPrice)} → {formatUSD(o.exitPrice ?? 0)}, {formatDateTime(o.triggeredAt!)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display font-semibold text-primary tabular">{formatSignedUSD(o.realizedGain ?? 0)}</p>
                    <p className="text-xs text-muted">{formatPercent(((o.exitPrice ?? o.targetPrice) / o.entryPrice - 1) * 100, 1)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
