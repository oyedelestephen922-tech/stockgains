"use client";
import { useMemo } from "react";
import { useGainStore } from "@/store/gain-store";
import { analyticsService } from "@/services";
import { PageHeader, StatCard } from "@/components/layout/page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SimpleBars } from "@/components/charts/simple-bars";
import { formatUSDCompact } from "@/lib/utils";

export default function AnalyticsPage() {
  const { orders, summary } = useGainStore();
  const bySymbol = useMemo(() => analyticsService.gainsBySymbol(orders), [orders]);
  const dist = useMemo(() => analyticsService.targetDistribution(orders), [orders]);
  const avgDays = analyticsService.averageTimeToTrigger(orders);
  const avgTarget = orders.length ? orders.reduce((s, o) => s + o.targetPercentage, 0) / orders.length : 0;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Analytics" subtitle="How your gain targets have played out." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Gain rate" value={`${summary.gainRate.toFixed(0)}%`} hint="Triggered vs. finished" accent />
        <StatCard label="Average target" value={`+${avgTarget.toFixed(1)}%`} />
        <StatCard label="Avg. time to trigger" value={`${avgDays.toFixed(1)} days`} />
        <StatCard label="Orders placed" value={orders.length.toString()} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Realized gains by stock</CardTitle></CardHeader>
          <CardContent>{bySymbol.length ? <SimpleBars data={bySymbol} xKey="symbol" yKey="gain" format={formatUSDCompact} /> : <p className="py-12 text-center text-sm text-muted">No triggered orders yet.</p>}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Target sizes you choose</CardTitle></CardHeader>
          <CardContent><SimpleBars data={dist} xKey="label" yKey="count" format={(n) => Math.round(n).toString()} /></CardContent>
        </Card>
      </div>
    </div>
  );
}
