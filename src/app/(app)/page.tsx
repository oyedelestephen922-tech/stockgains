"use client";
// Home: the whole site is visible immediately, no wallet needed to look around.
import Link from "next/link";
import { useMemo } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useGainStore } from "@/store/gain-store";
import { useAuth } from "@/store/auth-provider";
import { analyticsService, stockService } from "@/services";
import { GAIN_PRESETS, targetFromPercent } from "@/lib/gain-math";
import { activeChain } from "@/lib/chains";
import { cn, formatSignedUSD, formatUSD } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SGLogo } from "@/components/brand/sg-logo";
import { RisingLines } from "@/components/landing/rising-lines";
import { GainDial, StepChips, useGainLoop } from "@/components/gain/gain-engine";
import { Change, StockAvatar } from "@/components/gain/bits";
import { Sparkline } from "@/components/charts/sparkline";
import { GainsChart } from "@/components/charts/gains-chart";
import { CountUp } from "@/components/feedback/count-up";
import { MeetGainsSection } from "@/components/landing/meet-gains-section";

const wrap = "mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-8";

const STEPS = [
  { k: "01 · PICK", t: "Choose a stock", b: "Pick an xStock you hold on Ink, like wNVDAx." },
  { k: "02 · SET", t: "Set your gain", b: "Tap +5% to +25% or type the exact price you want to sell at." },
  { k: "03 · WATCH", t: "Let it trigger", b: "The keeper watches the Uniswap price for you, around the clock." },
  { k: "04 · TAKE", t: "Take the profit", b: "At your target it sells, and USDG lands straight in your wallet." },
];

const reveal = { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-80px" }, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } } as const;

export default function HomePage() {
  const { stocks, orders, summary, ready } = useGainStore();
  const { isGuest } = useAuth();
  const loop = useGainLoop();
  const stats = useMemo(() => analyticsService.gainStats(orders), [orders]);
  const avgDays = useMemo(() => analyticsService.averageTimeToTrigger(orders), [orders]);

  return (
    <div className="overflow-x-clip">
      {/* HERO */}
      <section className="relative isolate border-b border-border">
        <div className="bg-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" aria-hidden />
        <div className="absolute inset-0 -z-10"><RisingLines /></div>
        <div className={cn(wrap, "grid items-center gap-12 py-14 lg:grid-cols-[1.2fr_1fr] lg:py-20")}>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted">{activeChain.name.replace(" Testnet", "")} · Take-profit orders</p>
            <h1 className="mt-5 text-balance text-[clamp(2.5rem,6vw,5.25rem)] font-bold leading-[1.0] tracking-[-0.04em]">
              <span className="block">Stocks go up.</span>
              <span className="block">You take <span className="text-primary">the gain.</span></span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
              Choose a tokenized stock on Ink, set your profit target, and StockGains sells it through Uniswap the moment the market pays your price, straight to your wallet in USDG.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/gain-orders/new" className={buttonVariants({ size: "lg" })}>Set a gain</Link>
              <a href="#how" className={buttonVariants({ size: "lg", variant: "outline" })}>How a gain order works</a>
            </div>
            <p className="mt-6 text-xs text-muted tabular">
              {stocks.length || 3} xStocks on Ink · presets +5% to +25% · cancel any time
            </p>
          </div>
          <div>
            <GainDial loop={loop} logoSize={150} />
            <StepChips step={loop.step} className="mt-12 justify-center" />
          </div>
        </div>
      </section>

      {/* MEET $GAINS TOKEN & CONTRACT */}
      <MeetGainsSection />

      {/* LIVE STOCKS */}
      <section className={cn(wrap, "py-14")}>
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">Live stocks</h2>
            <p className="mt-1 text-sm text-muted">Tap a preset to set your gain. {stockService.source.simulated ? "Prices are a simulated demo feed." : "Live xStock prices from Uniswap on Ink."}</p>
          </div>
          <Link href="/stocks" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">All stocks <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {!ready && stocks.length === 0
            ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[168px] rounded-2xl" />)
            : stocks.map((s, i) => (
                <motion.div key={s.id} {...reveal} transition={{ ...reveal.transition, delay: (i % 4) * 0.05 }}>
                  <div className="group flex h-full flex-col rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-fg/30">
                    <Link href={`/stocks/${s.symbol}`} className="flex items-start gap-3">
                      <StockAvatar stock={s} size={40} />
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-lg font-bold leading-none">{s.symbol}</p>
                        <p className="mt-1 truncate text-xs text-muted">{s.name}</p>
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-muted transition-colors group-hover:text-fg" />
                    </Link>
                    <div className="mt-4 flex items-end justify-between gap-2">
                      <div>
                        <p className="font-display text-xl font-semibold tabular">{formatUSD(s.price)}</p>
                        <Change value={s.changePercent} className="text-xs" />
                      </div>
                      <Sparkline symbol={s.symbol} width={88} height={30} />
                    </div>
                    <div className="mt-4 border-t border-border pt-3">
                      {s.activeOrder ? (
                        <Link href={`/gain-orders/${s.activeOrder.id}`} className="flex items-center gap-2 text-xs font-semibold text-primary">
                          <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary" />
                          Gain order at {formatUSD(s.activeOrder.targetPrice)}
                        </Link>
                      ) : (
                        <div className="flex gap-1.5">
                          {GAIN_PRESETS.slice(0, 3).map((pct) => (
                            <Link key={pct} href={`/gain-orders/new?symbol=${s.symbol}`} title={`Sell at ${formatUSD(targetFromPercent(s.price, pct))}`}
                              className="flex-1 rounded-full border border-border py-1.5 text-center text-xs font-bold hover:border-primary hover:bg-primary hover:text-primary-fg">
                              +{pct}%
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
        </div>

        {/* stat strip */}
        <motion.dl {...reveal} className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border lg:grid-cols-4">
          {[
            { k: "Active gain orders", v: <CountUp value={summary.activeOrders} format={(n) => Math.round(n).toString()} />, h: "watching the market now" },
            { k: "Gains taken", v: <CountUp value={summary.realizedGains} format={formatSignedUSD} />, h: `across ${stats.triggeredCount} triggered orders`, accent: true },
            { k: "Gain rate", v: <CountUp value={summary.gainRate} format={(n) => `${n.toFixed(0)}%`} />, h: "of finished orders hit their target" },
            { k: "Avg. time to trigger", v: <CountUp value={avgDays} format={(n) => `${n.toFixed(1)} days`} />, h: "from order to gain" },
          ].map((x) => (
            <div key={x.k} className="bg-bg p-5">
              <dt className="text-xs text-muted">{x.k}</dt>
              <dd className={cn("mt-1 font-display text-2xl font-semibold tabular", x.accent && "text-primary")}>{x.v}</dd>
              <dd className="mt-1 text-xs text-muted">{x.h}</dd>
            </div>
          ))}
        </motion.dl>
        {isGuest && <p className="mt-2 text-right text-[11px] text-muted">Sample portfolio. Connect a wallet to see your own.</p>}
      </section>

      {/* HOW */}
      <section id="how" className="scroll-mt-20 border-y border-border bg-surface/50">
        <div className={cn(wrap, "py-16")}>
          <h2 className="text-2xl font-bold sm:text-3xl">What a gain order does</h2>
          <p className="mt-2 max-w-xl text-muted">One order per target. It stays active until it triggers or you cancel it.</p>
          <ol className="mt-8 grid gap-3 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <motion.li key={s.k} {...reveal} transition={{ ...reveal.transition, delay: i * 0.08 }} className="relative rounded-2xl border border-border bg-bg p-5">
                <p className={cn("text-[11px] font-bold tracking-[0.14em]", i === STEPS.length - 1 ? "text-primary" : "text-muted")}>{s.k}</p>
                <h3 className="mt-3 font-sans text-lg font-bold">{s.t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.b}</p>
                {i < STEPS.length - 1 && (
                  <span className="absolute -right-[13px] top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-bg text-muted md:flex" aria-hidden>
                    <ArrowRight className="h-3 w-3" />
                  </span>
                )}
              </motion.li>
            ))}
          </ol>
        </div>
      </section>

      {/* GAINS */}
      <section className={cn(wrap, "grid gap-6 py-16 lg:grid-cols-[1fr_2fr]")}>
        <div>
          <h2 className="text-2xl font-bold sm:text-3xl">Every gain, on the record</h2>
          <p className="mt-2 text-muted">Each triggered order books its profit to your history, so you always see what was actually taken.</p>
          <p className="mt-6 font-display text-4xl font-bold text-primary tabular"><CountUp value={stats.totalRealized} format={formatSignedUSD} /></p>
          <p className="text-sm text-muted">realized{isGuest ? " in the sample portfolio" : ""}</p>
          <Link href="/gains" className={cn(buttonVariants({ variant: "outline" }), "mt-6")}>Open My Gains</Link>
        </div>
        <motion.div {...reveal} className="rounded-2xl border border-border bg-surface p-5">
          {stats.history.length ? <GainsChart data={stats.history} height={280} /> : <p className="py-24 text-center text-sm text-muted">Your captured gains will chart here.</p>}
        </motion.div>
      </section>

      {/* GOOD TO KNOW */}
      <section className="border-t border-border">
        <div className={cn(wrap, "grid gap-px py-14 sm:grid-cols-3")}>
          {[
            ["Your keys stay yours", "StockGains never asks for a seed phrase. Your wallet signs each order."],
            ["Cancel any time", "Your shares sit in the order book until they sell. Cancel and they come straight back, even if the contract is paused."],
            ["Never below your target", "The contract refuses to sell for less than your price. If the market never gets there, nothing sells."],
          ].map(([t, b]) => (
            <div key={t} className="py-4 sm:px-6 sm:first:pl-0">
              <p className="font-display text-lg font-semibold">{t}</p>
              <p className="mt-1.5 text-sm text-muted">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="border-t border-border bg-surface/50">
        <div className={cn(wrap, "flex flex-col items-center py-20 text-center")}>
          <SGLogo size={88} duration={4.5} glow />
          <h2 className="mt-8 max-w-3xl text-balance text-3xl font-bold leading-tight sm:text-5xl">Your next gain shouldn&apos;t require staring at a chart.</h2>
          <Link href="/gain-orders/new" className={cn(buttonVariants({ size: "lg" }), "mt-8")}>Start Gaining</Link>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className={cn(wrap, "flex flex-col gap-4 py-8 text-xs text-muted md:flex-row md:items-center")}>
          <div className="flex items-center gap-2.5">
            <SGLogo size={24} duration={6} />
            <span className="font-display font-semibold text-fg">STOCKGAINS</span>
            <span>Stocks in. Gains out.</span>
          </div>
          <p className="md:ml-auto md:max-w-xl md:text-right">
            Independent software, not affiliated with Ink, Kraken, xStocks, Paxos, Uniswap or any stock issuer. Smart contracts are unaudited. Prices can move either way; a target may never be reached. Nothing here is investment advice.
          </p>
        </div>
      </footer>
    </div>
  );
}
