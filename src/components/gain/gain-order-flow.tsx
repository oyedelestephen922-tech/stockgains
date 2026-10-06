"use client";
// The five-step core flow: Choose stock → Amount → Set gain → Review → Activate.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, Wallet, AlertTriangle, ExternalLink, Sparkles } from "lucide-react";
import { useSignMessage, useSwitchChain } from "wagmi";
import { useWalletStatus, ConnectWalletModal } from "@/components/wallet/connect-wallet";
import { walletService } from "@/services/wallet-service";
import { activeChain, shortAddress, explorerTxUrl } from "@/lib/chains";
import { useVault } from "@/hooks/use-vault";
import type { AmountMode, GainOrder, Stock } from "@/lib/types";
import { useGainStore } from "@/store/gain-store";
import { useToast } from "@/store/toast-provider";
import { portfolioService, stockService } from "@/services";
import {
  estimatedProceeds, percentFromTarget, potentialGain, sharesFromAmount, targetFromPercent,
} from "@/lib/gain-math";
import { cn, formatPercent, formatSignedUSD, formatUSD, round2, uid } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { SGLogo } from "@/components/brand/sg-logo";
import { GainSetter } from "./gain-setter";
import { StockPicker } from "./stock-picker";
import { DemoBadge, StatusBadge, StockAvatar } from "./bits";

const STEPS = ["Choose your stock", "Choose amount", "Set your gain", "Review gain order", "Activate gain"] as const;

export function GainOrderFlow({ initialSymbol }: { initialSymbol?: string }) {
  const { stocks, orders, settings, createOrder, stockBySymbol } = useGainStore();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [stockId, setStockId] = useState<string | null>(null);
  const [mode, setMode] = useState<AmountMode>("shares");
  const [amountText, setAmountText] = useState("");
  const [targetPrice, setTargetPrice] = useState<number | null>(null);
  const [entryLocked, setEntryLocked] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<GainOrder | null>(null);
  const wallet = useWalletStatus();
  const { signMessageAsync } = useSignMessage();
  const { switchChain, isPending: switching } = useSwitchChain();
  const [walletModal, setWalletModal] = useState(false);
  const {
    isVaultConfigured,
    createOrderOnChain,
    claimFaucet,
    busy: vaultBusy,
    statusMessage: vaultStatus,
  } = useVault();

  useEffect(() => {
    if (initialSymbol && !stockId) {
      const s = stockBySymbol(initialSymbol);
      if (s) { setStockId(s.id); setStep(1); }
    }
  }, [initialSymbol, stockId, stockBySymbol]);

  const stock: Stock | undefined = stocks.find((s) => s.id === stockId);
  const held = stock?.position?.shares ?? 0;
  const committed = stock ? portfolioService.committedShares(orders, stock.id) : 0;
  const free = Math.max(0, held - committed);
  const amount = parseFloat(amountText);
  const shares = stock ? round2(sharesFromAmount(mode, amount, stock.price, free) * 10000) / 10000 : 0;
  const entry = entryLocked ?? stock?.price ?? 0;
  const target = targetPrice ?? (stock ? targetFromPercent(entry, settings?.defaultGainPreset ?? 10) : 0);

  // When the stock changes, reset dependent inputs
  useEffect(() => {
    if (!stock) return;
    setMode(stock.position ? "percent" : "shares");
    setAmountText(stock.position ? "100" : "");
    setTargetPrice(null);
    setEntryLocked(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stockId]);

  const amountError = useMemo(() => {
    if (!stock || !amountText) return null;
    if (!(shares > 0)) return "Enter an amount greater than zero.";
    if (held > 0 && shares > free + 1e-9) return `You have ${round2(free)} free shares (${round2(committed)} already in gain orders).`;
    return null;
  }, [stock, amountText, shares, held, free, committed]);

  const canNext = [
    Boolean(stock),
    Boolean(stock && shares > 0 && !amountError),
    Boolean(stock && target > stock.price),
    true,
    true,
  ][step];

  const go = (n: number) => {
    if (n === 2 && stock && entryLocked === null) setEntryLocked(stock.price); // lock reference price
    setStep(n);
  };

  async function activate() {
    if (!stock) return;
    if (!wallet.isConnected || !wallet.address) { setWalletModal(true); return; }
    setSubmitting(true);
    setError(null);
    try {
      const input = { stockId: stock.id, symbol: stock.symbol, shares, entryPrice: entry, targetPrice: target };
      let onChainOrderId: number | null = null;
      let txHash: string | null = null;
      let signature: string | null = null;

      if (isVaultConfigured && !wallet.wrongNetwork) {
        try {
          const res = await createOrderOnChain({
            symbol: stock.symbol,
            shares,
            targetPriceUSD: target,
          });
          onChainOrderId = res.onChainOrderId;
          txHash = res.txHash;
        } catch (contractErr) {
          setError(contractErr instanceof Error ? contractErr.message : "On-chain vault transaction failed.");
          return;
        }
      } else {
        try {
          signature = await signMessageAsync({ message: walletService.buildOrderAuthorization(input, wallet.address, uid("n")) });
        } catch (e) {
          setError(walletService.describeError(e));
          return;
        }
      }

      const order = await createOrder({
        ...input,
        walletAddress: wallet.address,
        authorizationSignature: signature ?? undefined,
        onChainOrderId,
        txHash,
      });
      setCreated(order);
      setStep(4);
      toast({ title: "Gain order active", body: `${stock.symbol} will take profit at ${formatUSD(order.targetPrice)}.` });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't activate the gain order. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function reset() {
    setCreated(null); setStockId(null); setStep(0); setAmountText(""); setTargetPrice(null); setEntryLocked(null);
  }

  return (
    <div className="mx-auto w-full max-w-xl">
      {/* Stepper */}
      <ol className="mb-6 flex items-center gap-1.5" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} className="flex-1">
            <div className={cn("h-1 rounded-full transition-colors duration-300", i <= step ? "bg-primary" : "bg-surface-2")} />
            <span className="sr-only">{label}{i === step ? " (current)" : ""}</span>
          </li>
        ))}
      </ol>
      <div className="mb-5 flex items-center gap-3">
        {step > 0 && step < 4 && (
          <button onClick={() => setStep(step - 1)} className="rounded-full border border-border p-2 hover:bg-surface" aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}
        <div>
          <p className="text-xs font-medium text-muted">Step {step + 1} of 5</p>
          <h2 className="text-xl font-semibold sm:text-2xl">{STEPS[step]}</h2>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
          {step === 0 && (
            <StockPicker stocks={stocks} selectedId={stockId ?? undefined} onSelect={(s) => { setStockId(s.id); go(1); }} />
          )}

          {step === 1 && stock && (
            <div>
              <SelectedStock stock={stock} />
              {isVaultConfigured && wallet.isConnected && (
                <div className="mt-3 flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5 text-muted">
                    <Sparkles className="h-3.5 w-3.5 text-primary" /> Testnet shares faucet
                  </span>
                  <button
                    type="button"
                    disabled={vaultBusy}
                    onClick={async () => {
                      try {
                        await claimFaucet(stock.symbol, 25);
                        toast({ title: "Testnet shares minted", body: `Minted 25 testnet ${stock.symbol} to your wallet.` });
                      } catch (e) {
                        toast({ title: "Faucet failed", body: e instanceof Error ? e.message : "Error" });
                      }
                    }}
                    className="font-semibold text-primary hover:underline disabled:opacity-50"
                  >
                    Claim 25 Test {stock.symbol}
                  </button>
                </div>
              )}
              <Segmented
                className="mt-5 w-full"
                value={mode}
                onChange={(m) => { setMode(m); setAmountText(m === "percent" ? "100" : ""); }}
                options={[
                  { value: "shares", label: "Shares" },
                  { value: "dollars", label: "Dollars" },
                  { value: "percent", label: "% of position", disabled: held === 0 },
                ]}
              />
              <label className="mt-4 flex items-center gap-2 rounded-2xl border border-border px-4 focus-within:border-primary">
                {mode === "dollars" && <span className="font-display text-2xl font-semibold">$</span>}
                <input
                  autoFocus
                  inputMode="decimal"
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  placeholder="0"
                  className="h-16 flex-1 bg-transparent font-display text-2xl font-semibold tabular focus:outline-none"
                  aria-label="Amount"
                />
                <span className="text-sm text-muted">{mode === "shares" ? "shares" : mode === "percent" ? "% of free shares" : "USD"}</span>
              </label>
              {mode === "percent" && (
                <div className="mt-3 flex gap-2">
                  {[25, 50, 75, 100].map((p) => (
                    <button key={p} onClick={() => setAmountText(String(p))} className={cn("flex-1 rounded-full border py-2 text-sm font-semibold", amountText === String(p) ? "border-primary text-primary" : "border-border hover:border-fg/40")}>
                      {p}%
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-3 text-sm text-muted">
                {held > 0
                  ? `You hold ${held} ${stock.symbol}; ${round2(free)} are free for a new gain order.`
                  : `You don't hold ${stock.symbol} yet. Activating opens the position at market, then sets your gain.`}
              </p>
              {shares > 0 && !amountError && <p className="mt-1 text-sm font-semibold">= {shares} shares ≈ {formatUSD(shares * stock.price)}</p>}
              {amountError && <p className="mt-2 text-sm text-primary">{amountError}</p>}
            </div>
          )}

          {step === 2 && stock && (
            <div>
              <SelectedStock stock={stock} compact />
              <div className="mt-5">
                <GainSetter entryPrice={entry} currentPrice={stock.price} shares={shares} targetPrice={target} onChange={setTargetPrice} />
              </div>
            </div>
          )}

          {step === 3 && stock && (
            <div className="rounded-3xl border border-border bg-surface p-5">
              <div className="flex items-center gap-3">
                <StockAvatar stock={stock} size={44} />
                <div className="flex-1">
                  <p className="font-display text-lg font-semibold">{stock.symbol}</p>
                  <p className="text-xs text-muted">{stock.name}</p>
                </div>
                <DemoBadge />
              </div>
              <dl className="mt-5 divide-y divide-border text-sm">
                <Row k="Position" v={`${shares} shares`} />
                <Row k="Entry" v={formatUSD(entry)} />
                <Row k="Target" v={formatUSD(target)} />
                <Row k="Target gain" v={formatPercent(percentFromTarget(entry, target), 1)} accent />
                <Row k="Estimated proceeds" v={formatUSD(estimatedProceeds(shares, target))} />
                <Row k="Potential gain" v={formatSignedUSD(potentialGain(shares, entry, target))} accent big />
              </dl>
              <div className={cn("mt-4 flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm",
                wallet.isConnected && !wallet.wrongNetwork ? "border-border" : "border-primary/50 bg-primary/5")}>
                {wallet.wrongNetwork ? <AlertTriangle className="h-4 w-4 text-primary" /> : <Wallet className="h-4 w-4 text-muted" />}
                <span className="flex-1">
                  {!wallet.isConnected ? "Connect a wallet to sign this order"
                    : wallet.wrongNetwork ? `Switch your wallet to ${activeChain.name}`
                    : isVaultConfigured
                      ? <>Vault Escrow: <span className="font-semibold tabular">{shortAddress(wallet.address)}</span> on {activeChain.name}</>
                      : <>Signing with <span className="font-semibold tabular">{shortAddress(wallet.address)}</span> on {activeChain.name}</>}
                </span>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                {isVaultConfigured ? (
                  <>When {stock.symbol} trades at or above {formatUSD(target)}, the Robinhood Chain Take-Profit Vault contract triggers a swap for {shares} shares into USDC and delivers the proceeds directly to your wallet. You can cancel at any time to retrieve your deposited shares.</>
                ) : (
                  <>When {stock.symbol} trades at or above {formatUSD(target)}, a take-profit sell for {shares} shares is triggered. Fills can differ from the target, and the price may never reach it. The order stays active until it triggers or you cancel it. Your wallet signs to authorise it (free, no funds move).</>
                )}
              </p>
            </div>
          )}

          {step === 4 && created && stock && (
            <div className="flex flex-col items-center rounded-3xl border border-border bg-surface px-6 py-10 text-center">
              <SGLogo size={72} duration={3} glow />
              <h3 className="mt-6 text-2xl font-semibold">Gain order active</h3>
              <div className="mt-3"><StatusBadge status={created.status} /></div>
              <p className="mt-4 max-w-sm text-sm text-muted">
                Watching {stock.symbol} for {formatUSD(created.targetPrice)}. You&apos;ll be notified when the gain triggers.
              </p>
              {created.onChainOrderId && (
                <p className="mt-2 text-xs font-semibold text-muted">
                  Vault Order ID: #{created.onChainOrderId}
                </p>
              )}
              {created.txHash && (
                <a
                  href={explorerTxUrl(created.txHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
                >
                  View on Robinhood Chain Explorer <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <div className="mt-7 flex w-full flex-col gap-2 sm:flex-row">
                <Link href={`/gain-orders/${created.id}`} className={cn(buttonVariants(), "flex-1")}>View order</Link>
                <Button variant="outline" className="flex-1" onClick={reset}>Set another gain</Button>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <ConnectWalletModal open={walletModal} onClose={() => setWalletModal(false)} />
      {error && <p className="mt-4 rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">{error}</p>}

      {step > 0 && step < 4 && (
        <div className="sticky bottom-20 mt-6 md:static">
          {step < 3 ? (
            <Button size="lg" className="w-full" disabled={!canNext} onClick={() => go(step + 1)}>
              {step === 2 ? "Review gain order" : "Continue"}
            </Button>
          ) : (
            !wallet.isConnected ? (
              <Button size="lg" className="w-full" onClick={() => setWalletModal(true)}>
                <Wallet className="h-5 w-5" /> Connect wallet to activate
              </Button>
            ) : wallet.wrongNetwork ? (
              <Button size="lg" className="w-full" loading={switching}
                onClick={() => switchChain({ chainId: activeChain.id }, { onError: (e) => setError(walletService.describeError(e)) })}>
                Switch to {activeChain.name}
              </Button>
            ) : (
              <Button size="lg" className="w-full" loading={submitting || vaultBusy} onClick={activate}>
                <Check className="h-5 w-5" /> {vaultStatus ?? (submitting ? "Confirm in your wallet…" : isVaultConfigured ? "Deposit & Activate on Robinhood Chain" : "Activate gain order")}
              </Button>
            )
          )}
        </div>
      )}
    </div>
  );
}

function SelectedStock({ stock, compact }: { stock: Stock; compact?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border p-3">
      <StockAvatar stock={stock} size={compact ? 36 : 44} />
      <div className="flex-1">
        <p className="font-semibold">{stock.symbol}</p>
        <p className="text-xs text-muted">{stock.name}</p>
      </div>
      <div className="text-right">
        <p className="font-semibold tabular">{formatUSD(stock.price)}</p>
        <p className="flex items-center justify-end gap-1 text-xs text-muted"><span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary" />{stockService.source.simulated ? "Simulated price" : "Live price"}</p>
      </div>
    </div>
  );
}

function Row({ k, v, accent, big }: { k: string; v: string; accent?: boolean; big?: boolean }) {
  return (
    <div className="flex items-center justify-between py-3">
      <dt className="text-muted">{k}</dt>
      <dd className={cn("font-semibold tabular", accent && "text-primary", big && "font-display text-lg")}>{v}</dd>
    </div>
  );
}
