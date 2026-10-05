"use client";
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PricePoint } from "@/lib/types";
import { useThemeColors } from "@/hooks/use-theme-colors";
import { formatUSD } from "@/lib/utils";

export function PriceChart({
  data, target, entry, height = 280, range = "1D",
}: { data: PricePoint[]; target?: number; entry?: number; height?: number; range?: string }) {
  const c = useThemeColors();
  const prices = data.map((d) => d.price);
  const lo = Math.min(...prices, entry ?? Infinity);
  const hi = Math.max(...prices, target ?? -Infinity);
  const pad = (hi - lo) * 0.12 || 1;
  const fmtTime = (t: number) =>
    range === "1D"
      ? new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
      : new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="pc-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c.primary} stopOpacity={0.28} />
              <stop offset="100%" stopColor={c.primary} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="t" tickFormatter={fmtTime} tick={{ fill: c.muted, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={48} />
          <YAxis domain={[lo - pad, hi + pad]} hide />
          <Tooltip
            cursor={{ stroke: c.border }}
            contentStyle={{ background: c.bg, border: `1px solid ${c.border}`, borderRadius: 12, fontSize: 12 }}
            labelFormatter={(t) => fmtTime(Number(t))}
            formatter={(v) => [formatUSD(Number(v)), "Price"]}
          />
          {entry !== undefined && (
            <ReferenceLine y={entry} stroke={c.muted} strokeDasharray="4 4" label={{ value: `Entry ${formatUSD(entry)}`, position: "insideBottomLeft", fill: c.muted, fontSize: 11 }} />
          )}
          {target !== undefined && (
            <ReferenceLine y={target} stroke={c.primary} strokeDasharray="6 4" label={{ value: `Target ${formatUSD(target)}`, position: "insideTopLeft", fill: c.primary, fontSize: 11, fontWeight: 600 }} />
          )}
          <Area type="monotone" dataKey="price" stroke={c.primary} strokeWidth={2} fill="url(#pc-fill)" animationDuration={700} isAnimationActive />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
