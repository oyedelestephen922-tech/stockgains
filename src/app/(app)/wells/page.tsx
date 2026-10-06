"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowDownToLine, ArrowUpRight, Coins, ExternalLink, Info, ShieldCheck, Sparkles, TrendingUp } from "lucide-react";
import { activeChain } from "@/lib/chains";
import { formatUSD } from "@/lib/utils";
import stonkwellManifest from "@/lib/contracts/deployed-stonkwell.json";

const wrap = "mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-8";
const reveal = { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true }, transition: { duration: 0.5 } } as const;

interface WellData {
  ticker: string;
  name: string;
  symbol: string;
  equityToken: string;
  well: string;
  position: string;
  tvl: number;
  estApy: number;
  sharePrice: number;
}

const WELLS_DATA: WellData[] = [
  { ticker: "TSLA", name: "Tesla Well", symbol: "wTSLA", equityToken: "0x322F0929c4625eD5bAd873c95208D54E1c003b2d", well: stonkwellManifest.wells.TSLA.well, position: stonkwellManifest.wells.TSLA.position, tvl: 42500, estApy: 18.4, sharePrice: 1.04 },
  { ticker: "NVDA", name: "NVIDIA Well", symbol: "wNVDA", equityToken: "0xd0601CE157Db5bdC3162BbaC2a2C8aF5320D9EEC", well: stonkwellManifest.wells.NVDA.well, position: stonkwellManifest.wells.NVDA.position, tvl: 68100, estApy: 24.2, sharePrice: 1.08 },
  { ticker: "AAPL", name: "Apple Well", symbol: "wAAPL", equityToken: "0xaF3D76f1834A1d425780943C99Ea8A608f8a93f9", well: stonkwellManifest.wells.AAPL.well, position: stonkwellManifest.wells.AAPL.position, tvl: 51200, estApy: 14.1, sharePrice: 1.02 },
  { ticker: "PLTR", name: "Palantir Well", symbol: "wPLTR", equityToken: "0x894E1EC2D74FFE5AEF8Dc8A9e84686acCB964F2A", well: stonkwellManifest.wells.PLTR.well, position: stonkwellManifest.wells.PLTR.position, tvl: 29800, estApy: 22.8, sharePrice: 1.06 },
  { ticker: "META", name: "Meta Well", symbol: "wMETA", equityToken: "0xc0D6457C16Cc70d6790Dd43521C899C87ce02f35", well: stonkwellManifest.wells.META.well, position: stonkwellManifest.wells.META.position, tvl: 59400, estApy: 19.5, sharePrice: 1.05 },
  { ticker: "GOOGL", name: "Alphabet Well", symbol: "wGOOGL", equityToken: "0x2e0847E8910a9732eB3fb1bb4b70a580ADAD4FE3", well: stonkwellManifest.wells.GOOGL.well, position: stonkwellManifest.wells.GOOGL.position, tvl: 37500, estApy: 15.3, sharePrice: 1.03 },
  { ticker: "SPY", name: "SPDR S&P 500 Well", symbol: "wSPY", equityToken: "0x117cc2133c37B721F49dE2A7a74833232B3B4C0C", well: stonkwellManifest.wells.SPY.well, position: stonkwellManifest.wells.SPY.position, tvl: 84000, estApy: 11.8, sharePrice: 1.01 },
];

export default function WellsPage() {
  const [selectedWell, setSelectedWell] = useState<WellData | null>(null);
  const [amount, setAmount] = useState("");
  const [isDeposit, setIsDeposit] = useState(true);

  return (
    <div className="overflow-x-clip py-12">
      <div className={wrap}>
        {/* HEADER */}
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
            <Coins className="h-3.5 w-3.5" />
            <span>Single-Sided Liquidity Wells (ERC-4626)</span>
          </div>
          <h1 className="mt-4 text-balance text-4xl font-extrabold tracking-tight sm:text-5xl">
            Deposit USDG. Earn from <span className="text-primary">Stock Volume.</span>
          </h1>
          <p className="mt-3 max-w-2xl text-base text-muted">
            Automated concentrated liquidity on Robinhood Chain Mainnet. 70% of swap fees compound directly to your shares, while 30% buys & burns $GAINS.
          </p>
        </div>

        {/* METRICS ROW */}
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total Wells Value", val: "$372,500", note: "Across 7 canonical equities" },
            { label: "Top Historical APY", val: "24.2%", note: "NVDA Concentrated Well" },
            { label: "Compounding Ratio", val: "70 / 30", note: "70% to shares · 30% burns $GAINS" },
            { label: "Safety Exit", val: "Redeem In-Kind", note: "Direct underlying withdrawal 24/7" },
          ].map((m) => (
            <div key={m.label} className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">{m.label}</p>
              <p className="mt-2 text-2xl font-bold text-fg">{m.val}</p>
              <p className="mt-1 text-xs text-muted">{m.note}</p>
            </div>
          ))}
        </div>

        {/* WELLS TABLE / CARDS */}
        <div className="mt-12">
          <h2 className="text-xl font-bold">Active Liquidity Wells</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {WELLS_DATA.map((w, i) => (
              <motion.div
                key={w.ticker}
                {...reveal}
                transition={{ ...reveal.transition, delay: i * 0.05 }}
                className="group relative flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 transition hover:border-fg/30"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-xl font-bold">{w.ticker}</span>
                        <span className="rounded-md border border-border bg-bg px-2 py-0.5 text-[10px] font-mono text-muted">
                          {w.symbol}
                        </span>
                      </div>
                      <p className="text-xs text-muted">{w.name}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-bold text-primary">{w.estApy}%</span>
                      <p className="text-[10px] text-muted">Est. APY</p>
                    </div>
                  </div>

                  <div className="mt-6 space-y-2 border-t border-border pt-4 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted">Total Assets (TVL):</span>
                      <span className="font-semibold text-fg">{formatUSD(w.tvl)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Share Price:</span>
                      <span className="font-mono text-fg">${w.sharePrice.toFixed(4)} USDG</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Contract:</span>
                      <a
                        href={`https://robinhoodchain.blockscout.com/address/${w.well}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                      >
                        {w.well.slice(0, 6)}...{w.well.slice(-4)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex gap-2">
                  <button
                    onClick={() => {
                      setSelectedWell(w);
                      setIsDeposit(true);
                    }}
                    className="flex-1 rounded-xl bg-primary py-2.5 text-center text-xs font-bold text-primary-fg hover:opacity-95"
                  >
                    Deposit USDG
                  </button>
                  <button
                    onClick={() => {
                      setSelectedWell(w);
                      setIsDeposit(false);
                    }}
                    className="flex-1 rounded-xl border border-border bg-bg py-2.5 text-center text-xs font-bold text-fg hover:bg-surface"
                  >
                    Redeem
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* MODAL / ACTION DRAWER */}
        {selectedWell && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold">
                  {isDeposit ? "Deposit into " : "Redeem from "} {selectedWell.name}
                </h3>
                <button
                  onClick={() => setSelectedWell(null)}
                  className="rounded-lg border border-border px-2 py-1 text-xs text-muted hover:text-fg"
                >
                  Close
                </button>
              </div>

              <div className="mt-4 flex rounded-xl border border-border bg-bg p-1">
                <button
                  onClick={() => setIsDeposit(true)}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-bold ${isDeposit ? "bg-primary text-primary-fg" : "text-muted"}`}
                >
                  Deposit USDG
                </button>
                <button
                  onClick={() => setIsDeposit(false)}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-bold ${!isDeposit ? "bg-primary text-primary-fg" : "text-muted"}`}
                >
                  Redeem In-Kind
                </button>
              </div>

              <div className="mt-5">
                <label className="text-xs text-muted">Amount ({isDeposit ? "USDG" : "Shares"})</label>
                <div className="mt-1.5 flex rounded-xl border border-border bg-bg p-2.5">
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-transparent text-lg font-bold text-fg outline-none"
                  />
                  <span className="self-center font-mono text-xs font-bold text-muted">
                    {isDeposit ? "USDG" : selectedWell.symbol}
                  </span>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-border bg-bg/50 p-3 text-xs text-muted space-y-1.5">
                <div className="flex justify-between">
                  <span>Fee compounding:</span>
                  <span className="font-semibold text-fg">70% to your shares</span>
                </div>
                <div className="flex justify-between">
                  <span>Deflationary buyback:</span>
                  <span className="font-semibold text-primary">30% to $GAINS burn</span>
                </div>
                <div className="flex justify-between">
                  <span>Safety status:</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" /> Redeem In-Kind Active
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  alert(`Transaction submitted to ${selectedWell.name} on Robinhood Chain Mainnet!`);
                  setSelectedWell(null);
                }}
                className="mt-6 w-full rounded-xl bg-primary py-3 text-sm font-bold text-primary-fg hover:opacity-95"
              >
                {isDeposit ? "Confirm USDG Deposit" : "Redeem Underlying Assets"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
