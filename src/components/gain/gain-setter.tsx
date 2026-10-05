"use client";
// "Set Your Gain" — the central control. Purely presentational: it receives
// prices and reports a target price; maths comes from lib/gain-math.
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  GAIN_PRESETS, distanceToTarget, percentFromTarget, potentialGain, targetFromPercent,
} from "@/lib/gain-math";
import { cn, formatPercent, formatSignedUSD, formatUSD } from "@/lib/utils";
import { Segmented } from "@/components/ui/segmented";
import { CountUp } from "@/components/feedback/count-up";

export function GainSetter({
  entryPrice, currentPrice, shares, targetPrice, onChange,
}: {
  entryPrice: number;
  currentPrice: number;
  shares: number;
  targetPrice: number;
  onChange: (target: number) => void;
}) {
  const [mode, setMode] = useState<"percent" | "price">("percent");
  const pct = percentFromTarget(entryPrice, targetPrice);
  const [priceText, setPriceText] = useState(targetPrice.toFixed(2));
  const [pctText, setPctText] = useState(pct.toFixed(1));

  useEffect(() => {
    setPriceText(targetPrice.toFixed(2));
    setPctText(percentFromTarget(entryPrice, targetPrice).toFixed(1));
  }, [targetPrice, entryPrice]);

  const gain = potentialGain(shares, entryPrice, targetPrice);
  const distance = distanceToTarget(currentPrice, targetPrice);
  const invalid = targetPrice <= currentPrice;
  const activePreset = GAIN_PRESETS.find((p) => Math.abs(p - pct) < 0.05);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold">Set your target</p>
        <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: "percent", label: "Gain %" }, { value: "price", label: "Target price" }]} />
      </div>

      {mode === "percent" ? (
        <>
          <div className="mt-4 grid grid-cols-5 gap-2">
            {GAIN_PRESETS.map((p) => (
              <button
                key={p}
                onClick={() => onChange(targetFromPercent(entryPrice, p))}
                className={cn(
                  "relative h-14 rounded-2xl border text-base font-display font-semibold tabular transition-colors",
                  activePreset === p ? "border-primary text-primary-fg" : "border-border hover:border-fg/40"
                )}
                aria-pressed={activePreset === p}
              >
                {activePreset === p && <motion.span layoutId="preset" className="absolute inset-0 rounded-2xl bg-primary" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                <span className="relative">+{p}%</span>
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-center gap-2 rounded-2xl border border-border px-4 focus-within:border-primary">
            <span className="text-sm text-muted">Custom</span>
            <span className="ml-auto font-display text-lg font-semibold text-primary">+</span>
            <input
              inputMode="decimal"
              value={pctText}
              onChange={(e) => {
                setPctText(e.target.value);
                const v = parseFloat(e.target.value);
                if (Number.isFinite(v) && v > 0 && v < 1000) onChange(targetFromPercent(entryPrice, v));
              }}
              className="h-12 w-20 bg-transparent text-right font-display text-lg font-semibold tabular focus:outline-none"
              aria-label="Custom gain percentage"
            />
            <span className="font-display text-lg font-semibold">%</span>
          </label>
        </>
      ) : (
        <label className="mt-4 flex items-center gap-2 rounded-2xl border border-border px-4 focus-within:border-primary">
          <span className="text-sm text-muted">Sell when price reaches</span>
          <span className="ml-auto font-display text-2xl font-semibold">$</span>
          <input
            inputMode="decimal"
            value={priceText}
            onChange={(e) => {
              setPriceText(e.target.value);
              const v = parseFloat(e.target.value);
              if (Number.isFinite(v) && v > 0) onChange(v);
            }}
            className="h-16 w-36 bg-transparent text-right font-display text-2xl font-semibold tabular focus:outline-none"
            aria-label="Target price"
          />
        </label>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border">
        <Metric label="Current price" value={formatUSD(currentPrice)} />
        <Metric label="Target price" value={formatUSD(targetPrice)} strong />
        <Metric label="Potential gain" value={<CountUp value={gain} format={formatSignedUSD} />} strong />
        <Metric label="Distance to target" value={invalid ? "At or below price" : formatPercent(distance, 2)} />
      </dl>
      {invalid && <p className="mt-3 text-sm text-primary">Pick a target above the current price so there&apos;s a gain to take.</p>}
      <p className="mt-3 text-xs text-muted">
        Target gain {formatPercent(pct, 1)} from {formatUSD(entryPrice)}. Prices move unpredictably; a target may never be reached.
      </p>
    </div>
  );
}

function Metric({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cn("mt-0.5 font-display text-lg font-semibold tabular", strong && "text-primary")}>{value}</dd>
    </div>
  );
}
