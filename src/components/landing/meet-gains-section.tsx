"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Sparkles,
  ShieldCheck,
  Flame,
  TrendingUp,
  Coins,
  Vote,
  Zap,
  Copy,
  Check,
  ArrowRight,
  ExternalLink,
  Layers,
} from "lucide-react";
import { activeChain, explorerAddressUrl, robinhoodChain } from "@/lib/chains";
import { cn } from "@/lib/utils";

const wrap = "mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-8";
const reveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
} as const;

export function MeetGainsSection() {
  const [copiedStatus, setCopiedStatus] = useState(false);
  const [copiedRetire, setCopiedRetire] = useState(false);

  const officialCA = "0xB8cFE4FB7129adc2f0082b122083Ac41D32AAF2A";
  const retireAddress = "0x7bB85a5c856B50D2648f0Cf15E55358A68a75FCC";

  const handleCopyCA = () => {
    navigator.clipboard.writeText(officialCA);
    setCopiedStatus(true);
    setTimeout(() => setCopiedStatus(false), 2000);
  };

  const handleCopyRetire = () => {
    navigator.clipboard.writeText(retireAddress);
    setCopiedRetire(true);
    setTimeout(() => setCopiedRetire(false), 2000);
  };

  return (
    <section id="token" className="relative isolate scroll-mt-20 border-b border-border bg-surface/[0.35] py-20">
      {/* Background glow styling */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(240,36,58,0.06),transparent_70%)]"
        aria-hidden
      />

      <div className={wrap}>
        {/* SECTION HEADER */}
        <div className="flex flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Official Protocol Token</span>
          </div>
          <h2 className="mt-4 text-balance text-3xl font-extrabold tracking-tight sm:text-5xl">
            Meet <span className="text-primary">$GAINS</span>
          </h2>
          <p className="mt-4 max-w-2xl text-base text-muted sm:text-lg">
            The native utility, governance, and fee-capture engine powering the Stock Gains protocol on {activeChain.name}.
          </p>
        </div>

        {/* VERIFIED CONTRACT ADDRESS NOTICE BOX */}
        <motion.div
          {...reveal}
          className="mt-10 overflow-hidden rounded-2xl border border-primary/30 bg-surface/80 p-6 shadow-sm backdrop-blur-md"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-fg">Official Token Contract Address (CA)</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Robinhood Chain Mainnet
                  </span>
                </div>
                <p className="max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">
                  The official $GAINS ERC-20 token is live on Robinhood Chain Mainnet (Chain ID 4663). Use the verified
                  contract address below to inspect or add $GAINS to your wallet.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-bg/95 px-3.5 py-2 font-mono text-xs text-fg shadow-inner">
                <span className="select-all font-semibold sm:hidden">{officialCA.slice(0, 10)}...{officialCA.slice(-8)}</span>
                <span className="hidden select-all font-semibold sm:inline">{officialCA}</span>
              </div>
              <button
                type="button"
                onClick={handleCopyCA}
                className="flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-fg active:scale-95"
                title="Copy Contract Address"
              >
                {copiedStatus ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
                <span>{copiedStatus ? "Copied" : "Copy CA"}</span>
              </button>
              <a
                href={`${robinhoodChain.blockExplorers.default.url}/token/${officialCA}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-fg"
                title="View on Blockscout Explorer"
              >
                <ExternalLink className="h-4 w-4" />
                <span className="hidden sm:inline">Explorer</span>
              </a>
            </div>
          </div>
        </motion.div>

        {/* THE 70/30 FEE FLYWHEEL */}
        <div className="mt-16">
          <div className="text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
              <Layers className="h-4 w-4" />
              <span>Tokenomics Flywheel</span>
            </div>
            <h3 className="mt-2 text-2xl font-bold sm:text-3xl">The 70 / 30 Fee Flywheel</h3>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              How Stock Gains transforms equity trading and liquidity volume into automatic token buybacks and real yield.
            </p>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <motion.div
              {...reveal}
              className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-surface p-7 transition-all duration-300 hover:border-primary/40 hover:shadow-lg"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <TrendingUp className="h-6 w-6" />
                  </div>
                  <span className="rounded-full border border-primary/20 bg-primary/5 px-3 py-1 font-mono text-xs font-bold text-primary">
                    70% Allocation
                  </span>
                </div>
                <h4 className="mt-5 text-xl font-bold text-fg">70% to Liquidity Well Depositors</h4>
                <p className="mt-2.5 text-sm leading-relaxed text-muted">
                  70% of all swap and take-profit execution fees automatically compound directly into the share price of
                  Liquidity Wells. Depositors earn authentic, non-inflationary yield backed by active volume.
                </p>
              </div>
              <div className="mt-6 border-t border-border pt-4">
                <Link
                  href="/wells"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary transition-colors hover:underline"
                >
                  Deposit into Wells <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </motion.div>

            <motion.div
              {...reveal}
              transition={{ ...reveal.transition, delay: 0.1 }}
              className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-surface p-7 transition-all duration-300 hover:border-rose-500/40 hover:shadow-lg"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500">
                    <Flame className="h-6 w-6" />
                  </div>
                  <span className="rounded-full border border-rose-500/20 bg-rose-500/5 px-3 py-1 font-mono text-xs font-bold text-rose-500">
                    30% Deflationary
                  </span>
                </div>
                <h4 className="mt-5 text-xl font-bold text-fg">30% Permanent Buyback & Burn</h4>
                <p className="mt-2.5 text-sm leading-relaxed text-muted">
                  30% of protocol fees route through the timelocked{" "}
                  <code className="rounded bg-bg px-1.5 py-0.5 font-mono text-xs text-primary">StonkFeeRouter</code>{" "}
                  directly into{" "}
                  <code className="rounded bg-bg px-1.5 py-0.5 font-mono text-xs text-primary">StonkDrawdownRetire</code>{" "}
                  to market-buy and permanently burn $GAINS, making circulating supply systematically deflationary.
                </p>
              </div>
              <div className="mt-6 flex items-center justify-between border-t border-border pt-4 text-xs">
                <button
                  type="button"
                  onClick={handleCopyRetire}
                  className="inline-flex items-center gap-1.5 font-mono text-muted transition hover:text-fg"
                  title="Copy Burn Contract Address"
                >
                  <span>Burner: {retireAddress.slice(0, 6)}...{retireAddress.slice(-4)}</span>
                  {copiedRetire ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
                </button>
                <a
                  href={explorerAddressUrl(retireAddress)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-muted hover:text-fg hover:underline"
                >
                  Robinhood Chain (4663)
                </a>
              </div>
            </motion.div>
          </div>
        </div>

        {/* UPCOMING $GAINS UTILITIES */}
        <div className="mt-16">
          <div className="text-center sm:text-left">
            <h3 className="text-2xl font-bold sm:text-3xl">Protocol $GAINS Utilities</h3>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Built with utility, protocol governance, and direct value accrual from Day 1.
            </p>
          </div>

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
              <motion.div
                key={u.title}
                {...reveal}
                transition={{ ...reveal.transition, delay: i * 0.1 }}
                className="group rounded-2xl border border-border bg-surface p-6 transition-all hover:border-fg/30 hover:bg-surface-2/40"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary transition-transform group-hover:scale-105">
                  <u.icon className="h-5 w-5" />
                </div>
                <h4 className="mt-4 text-lg font-bold text-fg">{u.title}</h4>
                <p className="mt-2 text-sm leading-relaxed text-muted">{u.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>

        {/* TOKENOMICS PREVIEW */}
        <motion.div {...reveal} className="mt-16 rounded-2xl border border-border bg-surface p-8 backdrop-blur">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="text-xl font-bold text-fg">Tokenomics & Distribution</h3>
              <p className="mt-1 text-sm text-muted">Verified token distribution on Robinhood Chain Mainnet.</p>
            </div>
            <div className="flex flex-wrap gap-2.5 text-xs font-mono text-muted">
              <div className="rounded-xl border border-border bg-bg px-3.5 py-1.5">
                <span className="text-muted">Network:</span>{" "}
                <span className="font-bold text-fg">{activeChain.name.replace(" Testnet", "")} (4663)</span>
              </div>
              <div className="rounded-xl border border-border bg-bg px-3.5 py-1.5">
                <span className="text-muted">Ticker:</span> <span className="font-bold text-primary">$GAINS</span>
              </div>
              <div className="rounded-xl border border-border bg-bg px-3.5 py-1.5">
                <span className="text-muted">CA:</span>{" "}
                <span className="font-bold text-fg">{officialCA.slice(0, 6)}...{officialCA.slice(-4)}</span>
              </div>
              <div className="rounded-xl border border-border bg-bg px-3.5 py-1.5">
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
              <div key={item.label} className="rounded-xl border border-border bg-bg/80 p-4 transition-colors hover:border-primary/30">
                <p className="font-display text-2xl font-extrabold text-primary">{item.pct}</p>
                <p className="mt-1 text-sm font-semibold text-fg">{item.label}</p>
                <p className="mt-1 text-xs text-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
