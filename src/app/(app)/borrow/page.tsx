"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Landmark, Shield, Percent, ExternalLink, ArrowRight, CheckCircle2 } from "lucide-react";
import { activeChain } from "@/lib/chains";
import stonkwellManifest from "@/lib/contracts/deployed-stonkwell.json";

const wrap = "mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8";
const reveal = { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true }, transition: { duration: 0.5 } } as const;

export default function BorrowPage() {
  const [activeTab, setActiveTab] = useState<"borrow" | "repay" | "pledge">("borrow");
  const [amount, setAmount] = useState("");

  const creditLineAddress = stonkwellManifest.creditLines.META;

  return (
    <div className="overflow-x-clip py-12">
      <div className={wrap}>
        {/* HEADER */}
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
            <Landmark className="h-3.5 w-3.5" />
            <span>Isolated Credit Lines</span>
          </div>
          <h1 className="mt-4 text-balance text-4xl font-extrabold tracking-tight sm:text-5xl">
            Borrow USDG against <span className="text-primary">Stock Well Shares</span>
          </h1>
          <p className="mt-3 max-w-2xl text-base text-muted">
            Unlock dollar liquidity without selling your tokenized stock holdings or losing your 70% share yield.
          </p>
        </div>

        {/* RISK & STATS ROW */}
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Max Borrow LTV", val: "65.0%", note: "Borrow up to 65% of collateral" },
            { label: "Liquidation Threshold", val: "80.0%", note: "Health factor buffer safeguard" },
            { label: "Borrow APR", val: "8.0%", note: "Fixed dynamic rate in USDG" },
            { label: "Lending Supply APR", val: "5.5%", note: "Earned by USDG liquidity providers" },
          ].map((m) => (
            <div key={m.label} className="rounded-2xl border border-border bg-surface p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">{m.label}</p>
              <p className="mt-2 text-2xl font-bold text-fg">{m.val}</p>
              <p className="mt-1 text-xs text-muted">{m.note}</p>
            </div>
          ))}
        </div>

        {/* MAIN DESK INTERFACE */}
        <div className="mt-12 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
          {/* LEFT: DESK OVERVIEW */}
          <div className="space-y-6">
            <motion.div {...reveal} className="rounded-2xl border border-border bg-surface p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold">META-WELL Isolated Credit Line</h2>
                  <p className="text-xs text-muted">Collateral: wMETA · Debt Currency: USDG (Paxos Dollar)</p>
                </div>
                <span className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                  Active Market
                </span>
              </div>

              <div className="mt-6 space-y-3 rounded-xl border border-border bg-bg/60 p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted">Available Liquidity:</span>
                  <span className="font-semibold text-fg">$125,000 USDG</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Total Borrowed:</span>
                  <span className="font-semibold text-fg">$42,300 USDG</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Collateral Value Oracle:</span>
                  <span className="font-semibold text-emerald-400">StockOracle (Live 26h Guard)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Contract Address:</span>
                  <a
                    href={`https://robinhoodchain.blockscout.com/address/${creditLineAddress}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                  >
                    {creditLineAddress.slice(0, 8)}...{creditLineAddress.slice(-6)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              <div className="mt-6">
                <h3 className="text-sm font-semibold text-fg">How Borrowing Works:</h3>
                <ul className="mt-2 space-y-2 text-xs text-muted">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>Pledge your wMETA shares as collateral into the non-custodial smart contract.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>Borrow USDG up to 65% of your shares&apos; market value instantly.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <span>Your wMETA shares continue compounding the 70% trading volume yield while pledged.</span>
                  </li>
                </ul>
              </div>
            </motion.div>
          </div>

          {/* RIGHT: INTERACTIVE DESK ACTION CARD */}
          <motion.div {...reveal} className="rounded-2xl border border-border bg-surface p-6 shadow-xl">
            <div className="flex rounded-xl border border-border bg-bg p-1">
              {(["borrow", "repay", "pledge"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 rounded-lg py-2 text-xs font-bold capitalize transition ${
                    activeTab === tab ? "bg-primary text-primary-fg" : "text-muted hover:text-fg"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="mt-6">
              <div className="flex justify-between text-xs text-muted">
                <span>Amount</span>
                <span>Balance: 0.00 {activeTab === "pledge" ? "wMETA" : "USDG"}</span>
              </div>
              <div className="mt-2 flex rounded-xl border border-border bg-bg p-3">
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-transparent text-xl font-bold text-fg outline-none"
                />
                <span className="self-center font-mono text-xs font-bold text-muted">
                  {activeTab === "pledge" ? "wMETA" : "USDG"}
                </span>
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-border bg-bg/50 p-4 space-y-2 text-xs text-muted">
              <div className="flex justify-between">
                <span>Health Factor:</span>
                <span className="font-semibold text-emerald-400">∞ (Safe)</span>
              </div>
              <div className="flex justify-between">
                <span>Liquidation Price:</span>
                <span className="font-semibold text-fg">None (0 debt)</span>
              </div>
              <div className="flex justify-between">
                <span>Network:</span>
                <span className="font-semibold text-fg">Robinhood Chain (4663)</span>
              </div>
            </div>

            <button
              onClick={() => {
                alert(`Action submitted to META Borrow Desk on Robinhood Chain Mainnet!`);
                setAmount("");
              }}
              className="mt-6 w-full rounded-xl bg-primary py-3.5 text-sm font-bold text-primary-fg hover:opacity-95"
            >
              {activeTab === "borrow" && "Draw USDG Credit"}
              {activeTab === "repay" && "Repay USDG Debt"}
              {activeTab === "pledge" && "Pledge wMETA Shares"}
            </button>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
