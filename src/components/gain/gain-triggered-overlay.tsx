"use client";
// Global confirmation shown whenever the watcher triggers a gain.
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useGainStore } from "@/store/gain-store";
import { formatDateTime, formatPercent, formatSignedUSD, formatUSD, cn } from "@/lib/utils";
import { SGLogo } from "@/components/brand/sg-logo";
import { buttonVariants, Button } from "@/components/ui/button";
import { DemoBadge } from "./bits";

export function GainTriggeredOverlay() {
  const { triggerEvent, dismissTrigger } = useGainStore();
  const o = triggerEvent?.order;
  return (
    <AnimatePresence>
      {o && (
        // key per order so a queued trigger replays the entrance
        
        <motion.div key={o.id} className="fixed inset-0 z-[90] flex items-center justify-center p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-bg/85 backdrop-blur-md" onClick={dismissTrigger} />
          {/* Expanding rings: a quiet celebration */}
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              aria-hidden
              className="absolute h-40 w-40 rounded-full border border-primary/40"
              initial={{ scale: 0.6, opacity: 0.7 }}
              animate={{ scale: 4.2, opacity: 0 }}
              transition={{ duration: 2.4, delay: 0.35 + i * 0.45, ease: "easeOut" }}
            />
          ))}
          <motion.div
            role="alertdialog"
            aria-label="Gain triggered"
            initial={{ y: 24, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
            className="relative w-full max-w-md rounded-3xl border border-border bg-bg p-7 text-center shadow-glow"
          >
            <div className="flex justify-center"><SGLogo size={96} duration={2.2} glow /></div>
            <motion.h2 initial={{ letterSpacing: "0.3em", opacity: 0 }} animate={{ letterSpacing: "0.02em", opacity: 1 }} transition={{ delay: 0.25, duration: 0.6 }} className="mt-6 text-3xl font-bold">
              Gain triggered
            </motion.h2>
            <p className="mx-auto mt-2 max-w-xs text-sm text-muted">Your target was reached and the take-profit order was triggered.</p>
            <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border text-left">
              <Cell k="Stock" v={o.symbol} />
              <Cell k="Time" v={formatDateTime(o.triggeredAt ?? new Date().toISOString())} />
              <Cell k="Entry" v={formatUSD(o.entryPrice)} />
              <Cell k="Exit" v={formatUSD(o.exitPrice ?? o.targetPrice)} />
              <div className="col-span-2 bg-surface px-4 py-4">
                <dt className="text-xs text-muted">Gain</dt>
                <dd className="mt-0.5 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-bold text-primary tabular">{formatSignedUSD(o.realizedGain ?? 0)}</span>
                  <span className="text-sm font-semibold text-primary">{formatPercent(((o.exitPrice ?? o.targetPrice) / o.entryPrice - 1) * 100, 1)}</span>
                </dd>
              </div>
            </dl>
            {triggerEvent?.simulated && <DemoBadge className="mt-4" />}
            <div className="mt-6 flex gap-2">
              <Link href={`/gain-orders/${o.id}`} onClick={dismissTrigger} className={cn(buttonVariants(), "flex-1")}>View order</Link>
              <Button variant="outline" className="flex-1" onClick={dismissTrigger}>Done</Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Cell({ k, v }: { k: string; v: string }) {
  return (
    <div className="bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{k}</dt>
      <dd className="mt-0.5 font-semibold tabular">{v}</dd>
    </div>
  );
}
