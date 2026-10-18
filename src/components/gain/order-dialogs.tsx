"use client";
import { useEffect, useState } from "react";
import type { GainOrder } from "@/lib/types";
import { useGainStore } from "@/store/gain-store";
import { useToast } from "@/store/toast-provider";
import { portfolioService } from "@/services";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { GainSetter } from "./gain-setter";
import { formatUSD, round2 } from "@/lib/utils";

import { useVault } from "@/hooks/use-vault";
import { walletService } from "@/services/wallet-service";

export type OrderDialogKind = "target" | "amount" | "cancel" | null;

export function OrderDialogs({ order, kind, onClose }: { order: GainOrder | null; kind: OrderDialogKind; onClose: () => void }) {
  const { stocks, positions, orders, updateTarget, updateAmount, cancelOrder } = useGainStore();
  const { cancelOrderOnChain, updateOrderOnChain, busy: vaultBusy, statusMessage: vaultStatus } = useVault();
  const toast = useToast();
  const [target, setTarget] = useState(0);
  const [shares, setShares] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (order) { setTarget(order.targetPrice); setShares(String(order.amount)); setError(null); }
  }, [order, kind]);

  if (!order) return null;
  const stock = stocks.find((s) => s.id === order.stockId);
  const pos = positions.find((p) => p.stockId === order.stockId);
  const maxShares = (pos?.shares ?? order.amount) - portfolioService.committedShares(orders, order.stockId, order.id);

  const run = async (fn: () => Promise<void>, msg: string) => {
    setBusy(true); setError(null);
    try { await fn(); toast({ title: msg }); onClose(); }
    catch (e) { setError(walletService.describeError(e)); }
    finally { setBusy(false); }
  };

  const onChain = Boolean(order.onChainOrderId);
  const inOrderBook = Boolean(order.onChainOrderId && order.onChainContract);

  // On-chain orders change on-chain first; the app's copy follows once that succeeds.
  const saveOnChain = async (nextShares: number, nextTarget: number) => {
    if (!onChain) return;
    if (!inOrderBook) throw new Error("This order is in the previous vault and can't be edited. Cancel it and place a new one.");
    await updateOrderOnChain({ onChainOrderId: order.onChainOrderId!, symbol: order.symbol, shares: nextShares, targetPriceUSD: nextTarget });
  };

  const handleTarget = async () => {
    if (stock && !(target > stock.price)) throw new Error("Set a target above the current price.");
    await saveOnChain(order.amount, target);
    await updateTarget(order, target);
  };

  const handleAmount = async () => {
    const n = parseFloat(shares);
    if (!(n > 0)) throw new Error("Enter an amount greater than zero.");
    if (n > maxShares + 1e-9) throw new Error(`You can use up to ${round2(maxShares)} shares.`);
    await saveOnChain(n, order.targetPrice);
    await updateAmount(order, n);
  };

  const handleCancel = async () => {
    if (order.onChainOrderId) {
      await cancelOrderOnChain(order.onChainOrderId, order.onChainContract);
    }
    await cancelOrder(order);
  };

  return (
    <>
      <Dialog open={kind === "target"} onClose={onClose} title={`Edit ${order.symbol} target`}>
        <GainSetter entryPrice={order.entryPrice} currentPrice={stock?.price ?? order.entryPrice} shares={order.amount} targetPrice={target} onChange={setTarget} />
        {vaultStatus && <p className="mt-2 text-xs text-primary animate-pulse">{vaultStatus}</p>}
        {error && <p className="mt-3 text-sm text-primary">{error}</p>}
        <Button className="mt-5 w-full" size="lg" loading={busy} onClick={() => run(handleTarget, "Target updated")}>Save target</Button>
      </Dialog>

      <Dialog open={kind === "amount"} onClose={onClose} title={`Change ${order.symbol} amount`}>
        <Label htmlFor="amt">Shares in this gain order</Label>
        <div className="flex gap-2">
          <Button variant="outline" size="icon" aria-label="Decrease" onClick={() => setShares(String(Math.max(0, round2(parseFloat(shares || "0") - 1))))}>−</Button>
          <Input id="amt" inputMode="decimal" value={shares} onChange={(e) => setShares(e.target.value)} className="text-center text-lg font-semibold" />
          <Button variant="outline" size="icon" aria-label="Increase" onClick={() => setShares(String(Math.min(maxShares, round2(parseFloat(shares || "0") + 1))))}>+</Button>
        </div>
        <p className="mt-2 text-sm text-muted">Up to {round2(maxShares)} shares available.</p>
        {vaultStatus && <p className="mt-2 text-xs text-primary animate-pulse">{vaultStatus}</p>}
        {error && <p className="mt-3 text-sm text-primary">{error}</p>}
        <Button className="mt-5 w-full" size="lg" loading={busy} onClick={() => run(handleAmount, "Amount updated")}>Save amount</Button>
      </Dialog>

      <Dialog open={kind === "cancel"} onClose={onClose} title="Cancel gain order?">
        <p className="text-sm text-muted">
          {order.onChainOrderId ? (
            <>Cancelling on-chain order #{order.onChainOrderId} sends your {order.symbol} shares straight back to your wallet.</>
          ) : (
            <>{order.symbol} will stop being watched for {formatUSD(order.targetPrice)}. Your shares stay in your portfolio.</>
          )}
        </p>
        {vaultStatus && <p className="mt-2 text-xs text-primary animate-pulse">{vaultStatus}</p>}
        {error && <p className="mt-3 text-sm text-primary">{error}</p>}
        <div className="mt-6 flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>Keep order</Button>
          <Button variant="secondary" className="flex-1" loading={busy || vaultBusy} onClick={() => run(handleCancel, "Gain order cancelled and refunded")}>Cancel order</Button>
        </div>
      </Dialog>
    </>
  );
}
