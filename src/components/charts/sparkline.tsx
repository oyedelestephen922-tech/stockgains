"use client";
import { useEffect, useState } from "react";
import { stockService } from "@/services";
import type { PricePoint } from "@/lib/types";

/** Tiny SVG sparkline — no chart library needed for this size. */
export function Sparkline({ symbol, width = 96, height = 32 }: { symbol: string; width?: number; height?: number }) {
  const [pts, setPts] = useState<PricePoint[]>([]);
  useEffect(() => { stockService.getHistory(symbol, "1D").then(setPts); }, [symbol]);
  if (pts.length < 2) return <span style={{ width, height }} className="inline-block" />;
  const ys = pts.map((p) => p.price);
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${((i / (pts.length - 1)) * width).toFixed(1)} ${(height - ((p.price - lo) / (hi - lo || 1)) * (height - 4) - 2).toFixed(1)}`).join(" ");
  const up = ys[ys.length - 1] >= ys[0];
  return (
    <svg width={width} height={height} aria-hidden>
      <path d={d} fill="none" strokeWidth="1.5" style={{ stroke: up ? "rgb(var(--primary))" : "rgb(var(--down))" }} />
    </svg>
  );
}
