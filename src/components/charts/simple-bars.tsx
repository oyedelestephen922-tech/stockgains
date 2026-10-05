"use client";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useThemeColors } from "@/hooks/use-theme-colors";

export function SimpleBars({ data, xKey, yKey, format, height = 220 }: { data: Record<string, string | number>[]; xKey: string; yKey: string; format: (n: number) => string; height?: number }) {
  const c = useThemeColors();
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <XAxis dataKey={xKey} tick={{ fill: c.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(v) => format(Number(v))} tick={{ fill: c.muted, fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
          <Tooltip cursor={{ fill: c.surface }} contentStyle={{ background: c.bg, border: `1px solid ${c.border}`, borderRadius: 12, fontSize: 12 }} formatter={(v) => [format(Number(v)), ""]} />
          <Bar dataKey={yKey} fill={c.primary} radius={[6, 6, 2, 2]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
