"use client";
// The "Gain engine": the rotating EG logo at the heart of a target ring.
// The ring fills like a price climbing to its target, then the gain triggers
// and the loop starts again. The logo itself is the button to set a gain.
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useAnimationFrame, useReducedMotion } from "framer-motion";
import { Check, X } from "lucide-react";
import { SGLogo } from "@/components/brand/sg-logo";
import { buttonVariants } from "@/components/ui/button";
import { cn, formatUSD } from "@/lib/utils";

const LOOP = 7000;       // ms per cycle
const FILL_END = 0.64;   // fraction of the loop spent climbing
const ENTRY = 120;
const TARGET = 138;      // +15%
const STEPS = ["Pick a stock", "Set your gain", "Activate", "Let it trigger", "Take profit"];
const HIDE_KEY = "gs:hide-gain-engine";

export function GainEngine() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => { try { setHidden(localStorage.getItem(HIDE_KEY) === "1"); } catch {} }, []);
  const loop = useGainLoop(hidden);
  if (hidden) return null;
  const { step } = loop;

  return (
    <section className="relative mb-6 overflow-hidden rounded-3xl border border-border bg-surface" aria-label="How stock gains work">
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_75%_50%,black,transparent_70%)]" aria-hidden />
      <button
        onClick={() => { setHidden(true); try { localStorage.setItem(HIDE_KEY, "1"); } catch {} }}
        className="absolute right-3 top-3 z-10 rounded-full p-2 text-muted hover:bg-surface-2 hover:text-fg"
        aria-label="Hide this explainer"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="relative grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h2 className="text-balance text-3xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-4xl">
            Pick a stock. Set a target. The gain takes itself.
          </h2>
          <p className="mt-4 max-w-lg leading-relaxed text-muted">
            A gain order sells automatically the moment a stock reaches the price you chose, so the profit is taken instead of hoped for.
            If the price never gets there, nothing sells and you keep your shares.
          </p>
          <StepChips step={step} />
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/gain-orders/new" className={buttonVariants({ size: "lg" })}>Set a gain</Link>
            <Link href="/stocks" className={buttonVariants({ size: "lg", variant: "outline" })}>Browse stocks</Link>
          </div>
        </div>
        <GainDial loop={loop} />
      </div>
      <p className="relative border-t border-border px-6 py-3 text-[11px] text-muted sm:px-10">{ILLUSTRATION_NOTE}</p>
    </section>
  );
}

export const ILLUSTRATION_NOTE = `Illustration: 10 shares, entry ${formatUSD(ENTRY)}, target ${formatUSD(TARGET)}. Not live data; real prices can move either way.`;

export function StepChips({ step, className }: { step: number; className?: string }) {
  return (
    <ol className={cn("mt-6 flex flex-wrap gap-2", className)} aria-label="Steps">
      {STEPS.map((s, i) => (
        <li
          key={s}
          className={cn(
            "flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors duration-300",
            i === step ? "border-primary bg-primary text-primary-fg" : i < step ? "border-primary/40 text-fg" : "border-border text-muted"
          )}
        >
          <span className="tabular">{i + 1}</span>{s}
        </li>
      ))}
    </ol>
  );
}

/** Shared animation clock: price climbs to target, gain triggers, repeat. */
export function useGainLoop(paused = false) {
  const reduced = useReducedMotion();
  const [t, setT] = useState(1);
  const [cycle, setCycle] = useState(0);
  useAnimationFrame((time) => {
    if (reduced || paused) return;
    const n = Math.floor(time / LOOP);
    setT((time % LOOP) / LOOP);
    setCycle((c) => (c === n ? c : n));
  });
  const raw = Math.min(1, t / FILL_END);
  const p = reduced ? 1 : 1 - Math.pow(1 - raw, 2.2);
  const triggered = Boolean(reduced) || t >= FILL_END;
  const step = triggered ? 4 : p < 0.12 ? 0 : p < 0.3 ? 1 : p < 0.45 ? 2 : 3;
  return { p, triggered, step, cycle, reduced: Boolean(reduced), price: ENTRY + (TARGET - ENTRY) * p };
}

type Loop = ReturnType<typeof useGainLoop>;

/** The dial: target ring + spinning EG logo (the logo is the "set a gain" button). */
export function GainDial({ loop, className, logoSize = 128 }: { loop: Loop; className?: string; logoSize?: number }) {
  const { p, triggered, cycle, reduced, price } = loop;
  const R = 44;
  const C = 2 * Math.PI * R;
  const angle = -Math.PI / 2 + p * 2 * Math.PI;
  const head = { x: 50 + R * Math.cos(angle), y: 50 + R * Math.sin(angle) };
  return (
    <div className={cn("relative mx-auto aspect-square w-full max-w-[340px]", className)}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
        {/* tick marks */}
        {Array.from({ length: 40 }).map((_, i) => {
          const a = (i / 40) * 2 * Math.PI - Math.PI / 2;
          const long = i % 10 === 0;
          const r1 = long ? 36.5 : 38;
          return (
            <line
              key={i}
              x1={50 + r1 * Math.cos(a)} y1={50 + r1 * Math.sin(a)}
              x2={50 + 39.5 * Math.cos(a)} y2={50 + 39.5 * Math.sin(a)}
              strokeWidth={long ? 0.7 : 0.4}
              style={{ stroke: i / 40 <= p ? "rgb(var(--primary) / 0.8)" : "rgb(var(--fg) / 0.18)" }}
            />
          );
        })}
        <circle cx="50" cy="50" r={R} fill="none" strokeWidth="2.2" style={{ stroke: "rgb(var(--fg) / 0.08)" }} />
        <circle
          cx="50" cy="50" r={R} fill="none" strokeWidth="2.6" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - p)}
          transform="rotate(-90 50 50)"
          style={{ stroke: "rgb(var(--primary))", filter: "drop-shadow(0 0 2px rgb(var(--primary) / 0.6))" }}
        />
        <circle cx={head.x} cy={head.y} r="2.2" style={{ fill: "rgb(var(--primary))" }} />
        <circle cx={head.x} cy={head.y} r="4" style={{ fill: "rgb(var(--primary) / 0.2)" }} />
      </svg>

      {/* target flag at 12 o'clock */}
      <span className="absolute left-1/2 top-[-2px] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full bg-fg px-2.5 py-1 text-[11px] font-bold text-bg">
        Target +15%
      </span>

      {/* pulse rings when triggered */}
      <AnimatePresence>
        {triggered && !reduced && [0, 1].map((i) => (
          <motion.span
            key={`${cycle}-${i}`}
            className="absolute inset-[14%] rounded-full border-2 border-primary"
            initial={{ scale: 0.9, opacity: 0.7 }}
            animate={{ scale: 1.35, opacity: 0 }}
            transition={{ duration: 1.4, delay: i * 0.35, ease: "easeOut" }}
          />
        ))}
      </AnimatePresence>

      {/* the logo is the button */}
      <Link
        href="/gain-orders/new"
        className="group absolute inset-0 m-auto flex h-[52%] w-[52%] flex-col items-center justify-center rounded-full focus-visible:outline-offset-4"
        aria-label="Set a gain"
      >
        <motion.span animate={triggered && !reduced ? { scale: [1, 1.08, 1] } : { scale: 1 }} transition={{ duration: 0.6 }} className="transition-transform duration-200 group-hover:scale-105">
          <SGLogo size={logoSize} duration={3.5} glow />
        </motion.span>
        <span className="mt-2 text-[11px] font-semibold text-muted opacity-0 transition-opacity group-hover:opacity-100">Tap to set a gain</span>
      </Link>

      {/* status readout */}
      <div className="absolute inset-x-0 bottom-[-6px] flex justify-center">
        <AnimatePresence mode="wait" initial={false}>
          {triggered ? (
            <motion.span key="t" initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -6, opacity: 0 }}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-fg shadow-glow">
              <Check className="h-3.5 w-3.5" /> Gain triggered +{formatUSD((TARGET - ENTRY) * 10)}
            </motion.span>
          ) : (
            <motion.span key="w" initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -6, opacity: 0 }}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-bg px-3.5 py-1.5 text-xs font-semibold tabular">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary" />
              Watching {formatUSD(price)} → {formatUSD(TARGET)}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
