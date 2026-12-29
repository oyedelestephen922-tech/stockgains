"use client";

import { motion } from "framer-motion";
import { Sparkles, ShieldCheck, Users, AlertTriangle } from "lucide-react";
import { activeChain } from "@/lib/chains";
import { BuybackStats, BUYBACK } from "./buyback-stats";
import { GainsContract } from "./gains-contract";

const wrap = "mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-8";
const reveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
} as const;

const POINTS = [
  {
    icon: Users,
    title: "The community token",
    desc: "$GAINS is the community token of StockGains. It's how early users and supporters rally around the project.",
  },
  {
    icon: ShieldCheck,
    title: "Separate from your orders",
    desc: "Gain orders don't need $GAINS and never touch it. Your shares and USDG stay in the order book contract, not in any token mechanism.",
  },
  {
    icon: AlertTriangle,
    title: "No promises of returns",
    desc: BUYBACK.address
      ? "Holding $GAINS doesn't pay you fees or yield. Protocol fees are only ever used to buy and burn $GAINS, and every burn is public on-chain."
      : "Holding $GAINS doesn't earn fees, yield or buybacks. If utility is added later, it will be live on-chain and verifiable before we describe it here.",
  },
];

export function MeetGainsSection() {
  return (
    <section id="token" className="relative isolate scroll-mt-20 border-b border-border bg-surface/[0.35] py-20">
      <div
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(240,36,58,0.06),transparent_70%)]"
        aria-hidden
      />

      <div className={wrap}>
        <div className="flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Community token</span>
          </div>
          <h2 className="mt-4 text-balance text-3xl font-extrabold tracking-tight sm:text-5xl">
            Meet <span className="text-primary">$GAINS</span>
          </h2>
          <p className="mt-4 max-w-2xl text-base text-muted sm:text-lg">
            The community token behind StockGains on {activeChain.name.replace(" Testnet", "")}.
          </p>
        </div>

        <GainsContract />

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {POINTS.map((u, i) => (
            <motion.div
              key={u.title}
              {...reveal}
              transition={{ ...reveal.transition, delay: i * 0.1 }}
              className="group rounded-2xl border border-border bg-surface p-6 transition-all hover:border-fg/30 hover:bg-surface-2/40"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary transition-transform group-hover:scale-105">
                <u.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-fg">{u.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{u.desc}</p>
            </motion.div>
          ))}
        </div>

        <BuybackStats />

        <motion.p {...reveal} className="mx-auto mt-10 max-w-2xl text-center text-sm text-muted">
          Only trust the $GAINS contract address posted by the official StockGains account. Anyone else posting a
          &quot;$GAINS&quot; address is not us. Nothing here is financial advice.
        </motion.p>
      </div>
    </section>
  );
}
