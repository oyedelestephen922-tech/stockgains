"use client";
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useThemeColors } from "@/hooks/use-theme-colors";
import { formatUSD, formatUSDCompact } from "@/lib/utils";

export function GainsChart({ data, height = 260 }: { data: { date: string; gain: number; cumulative: number }[]; height?: number }) {
  const c = useThemeColors();
  const fmt = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 10, right: 4, bottom: 0, left: -8 }}>
          <XAxis dataKey="date" tickFormatter={fmt} tick={{ fill: c.muted, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={32} />
          <YAxis yAxisId="g" tickFormatter={(v) => formatUSDCompact(Number(v))} tick={{ fill: c.muted, fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
          <YAxis yAxisId="c" orientation="right" hide />
          <Tooltip
            cursor={{ fill: c.surface }}
            contentStyle={{ background: c.bg, border: `1px solid ${c.border}`, borderRadius: 12, fontSize: 12 }}
            labelFormatter={(d) => fmt(String(d))}
            formatter={(v, n) => [formatUSD(Number(v)), n === "gain" ? "Gain taken" : "Cumulative"]}
          />
          <Bar yAxisId="g" dataKey="gain" fill={c.primary} radius={[6, 6, 2, 2]} maxBarSize={22} animationDuration={700} />
          <Line yAxisId="c" type="monotone" dataKey="cumulative" stroke={c.fg} strokeWidth={1.5} dot={false} animationDuration={900} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
