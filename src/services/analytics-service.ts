import type { GainOrder, GainStats } from "@/lib/types";
import { round2 } from "@/lib/utils";

const DAY = 86400000;

export const analyticsService = {
  gainStats(orders: GainOrder[]): GainStats {
    const done = orders
      .filter((o) => o.status === "triggered" && o.triggeredAt)
      .sort((a, b) => new Date(a.triggeredAt!).getTime() - new Date(b.triggeredAt!).getTime());
    const gains = done.map((o) => o.realizedGain ?? 0);
    const now = Date.now();
    const within = (days: number) =>
      done.filter((o) => now - new Date(o.triggeredAt!).getTime() <= days * DAY).reduce((s, o) => s + (o.realizedGain ?? 0), 0);

    let cumulative = 0;
    const byDay = new Map<string, number>();
    for (const o of done) {
      const key = o.triggeredAt!.slice(0, 10);
      byDay.set(key, (byDay.get(key) ?? 0) + (o.realizedGain ?? 0));
    }
    const history = [...byDay.entries()].map(([date, gain]) => {
      cumulative += gain;
      return { date, gain: round2(gain), cumulative: round2(cumulative) };
    });

    const total = gains.reduce((a, b) => a + b, 0);
    return {
      totalRealized: round2(total),
      weekly: round2(within(7)),
      monthly: round2(within(30)),
      average: gains.length ? round2(total / gains.length) : 0,
      largest: gains.length ? round2(Math.max(...gains)) : 0,
      triggeredCount: done.length,
      history,
    };
  },

  gainsBySymbol(orders: GainOrder[]) {
    const map = new Map<string, number>();
    orders
      .filter((o) => o.status === "triggered")
      .forEach((o) => map.set(o.symbol, (map.get(o.symbol) ?? 0) + (o.realizedGain ?? 0)));
    return [...map.entries()].map(([symbol, gain]) => ({ symbol, gain: round2(gain) })).sort((a, b) => b.gain - a.gain);
  },

  targetDistribution(orders: GainOrder[]) {
    const buckets = [5, 10, 15, 20, 25];
    return buckets.map((b, i) => {
      const lo = i === 0 ? 0 : buckets[i - 1];
      const label = i === buckets.length - 1 ? `${lo}%+` : `≤${b}%`;
      const count = orders.filter((o) =>
        i === buckets.length - 1 ? o.targetPercentage > lo : o.targetPercentage > lo && o.targetPercentage <= b
      ).length;
      return { label, count };
    });
  },

  averageTimeToTrigger(orders: GainOrder[]) {
    const done = orders.filter((o) => o.status === "triggered" && o.triggeredAt);
    if (!done.length) return 0;
    const ms = done.reduce((s, o) => s + (new Date(o.triggeredAt!).getTime() - new Date(o.createdAt).getTime()), 0);
    return ms / done.length / DAY;
  },
};
