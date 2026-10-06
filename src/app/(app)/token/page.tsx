"use client";

import { motion } from "framer-motion";
import { Coins, Flame, ShieldAlert, Sparkles, TrendingUp, Vote, Zap, ExternalLink, Copy, Check } from "lucide-react";
import { useState } from "react";
import { activeChain } from "@/lib/chains";

const wrap = "mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8";
const reveal = { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true }, transition: { duration: 0.5 } } as const;

export default function TokenPage() {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText("TBA - Launching Soon on Robinhood Chain");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="overflow-x-clip py-12">
      <div className={wrap}>
        {/* HERO */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Protocol Token Teaser</span>
          </div>
          <h1 className="mt-4 text-balance text-4xl font-extrabold tracking-tight sm:text-6xl">
            Meet <span className="text-primary">$GAINS</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-muted">
            The native utility, governance, and fee-capture engine powering the Stock Gains protocol on {activeChain.name}.
          </p>
        </div>

        {/* CONTRACT ADDRESS NOTICE BOX */}
        <motion.div {...reveal} className="mt-10 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6 backdrop-blur">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
              <div>
                <p className="font-semibold text-fg">Official Token Contract Address (CA)</p>
                <p className="text-xs text-muted">
                  The $GAINS token contract has not been launched yet. Beware of impostor tokens on DEXs. The verified CA will be revealed here and on our official X account.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-bg/80 px-4 py-2 font-mono text-xs text-muted">
                <span className="font-semibold text-amber-400">[ LAUNCH COMING SOON ]</span>
              </div>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-muted transition hover:bg-surface-hover hover:text-fg"
                title="Copy Status"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        </motion.div>

        {/* THE 70/30 FLYWHEEL */}
        <div className="mt-16">
          <h2 className="text-2xl font-bold sm:text-3xl">The 70 / 30 Fee Flywheel</h2>
          <p className="mt-2 text-muted">How Stock Gains turns protocol trading and vault volume into non-stop token buybacks.</p>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <motion.div {...reveal} className="rounded-2xl border border-border bg-surface p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <TrendingUp className="h-6 w-6" />
              </div>
              <p className="mt-4 text-2xl font-bold text-fg">70% to Vault Depositors</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                70% of all swap and execution fees automatically compound directly into the share price of Liquidity Wells. Depositors earn authentic yield backed by high-volume tokenized equities.
              </p>
            </motion.div>

            <motion.div {...reveal} className="rounded-2xl border border-border bg-surface p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500">
                <Flame className="h-6 w-6" />
              </div>
              <p className="mt-4 text-2xl font-bold text-fg">30% Permanent Buyback & Burn</p>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                30% of protocol fees route through the timelocked <code className="text-xs text-primary font-mono">StonkFeeRouter</code> directly into <code className="text-xs text-primary font-mono">StonkDrawdownRetire</code> to continuously buy and burn $GAINS, making supply deflationary.
              </p>
            </motion.div>
          </div>
        </div>

        {/* UTILITY GRID */}
        <div className="mt-16">
          <h2 className="text-2xl font-bold sm:text-3xl">Upcoming $GAINS Utilities</h2>
          <p className="mt-2 text-muted">Designed for real DeFi utility, protocol alignment, and fee capture.</p>

          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Zap,
                title: "Tiered Fee Discounts",
                desc: "Hold $GAINS to reduce take-profit vault escrow fees down to 0% across all 7 canonical equity pairs.",
              },
              {
                icon: Coins,
                title: "Staking Revenue Share",
                desc: "Stake $GAINS to receive non-custodial dividend streams distributed directly in USDG (Paxos Dollar).",
              },
              {
                icon: Vote,
                title: "Governance & Listing Votes",
                desc: "Vote on upcoming tokenized equity listings, borrow desk collateral limits, and oracle staleness parameters.",
              },
            ].map((u, i) => (
              <motion.div key={u.title} {...reveal} transition={{ ...reveal.transition, delay: i * 0.1 }} className="rounded-2xl border border-border bg-surface p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <u.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-bold">{u.title}</h3>
                <p className="mt-2 text-sm text-muted leading-relaxed">{u.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>

        {/* TOKENOMICS PREVIEW */}
        <motion.div {...reveal} className="mt-16 rounded-2xl border border-border bg-surface p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="text-xl font-bold">Tokenomics Preview</h3>
              <p className="mt-1 text-sm text-muted">Fair community launch on Robinhood Chain Mainnet.</p>
            </div>
            <div className="flex flex-wrap gap-4 text-xs font-mono text-muted">
              <div className="rounded-xl border border-border bg-bg px-4 py-2">
                <span className="text-muted">Network:</span> <span className="font-bold text-fg">Robinhood Chain (4663)</span>
              </div>
              <div className="rounded-xl border border-border bg-bg px-4 py-2">
                <span className="text-muted">Ticker:</span> <span className="font-bold text-primary">$GAINS</span>
              </div>
              <div className="rounded-xl border border-border bg-bg px-4 py-2">
                <span className="text-muted">Standard:</span> <span className="font-bold text-fg">ERC-20</span>
              </div>
            </div>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Community & Liquidity", pct: "60%", desc: "DEX liquidity pool & early adopters" },
              { label: "Staking Rewards", pct: "20%", desc: "Emissions for liquidity well providers" },
              { label: "Protocol Treasury", pct: "15%", desc: "Ecosystem grants & continuous audits" },
              { label: "Core Contributors", pct: "5%", desc: "Vested linearly over 12 months" },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-border bg-bg p-4">
                <p className="text-2xl font-extrabold text-primary">{item.pct}</p>
                <p className="mt-1 text-sm font-semibold text-fg">{item.label}</p>
                <p className="mt-1 text-xs text-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
