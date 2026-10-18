"use client";
import Link from "next/link";
import { OnChainStatus } from "@/components/gain/on-chain-status";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Check, FlaskConical, Layers, Pencil, X } from "lucide-react";
import { useGainStore } from "@/store/gain-store";
import { isOpen, stockService } from "@/services";
import type { GainOrder, PricePoint } from "@/lib/types";
import { distanceToTarget, estimatedProceeds, potentialGain, progressToTarget } from "@/lib/gain-math";
import { PriceChart } from "@/components/charts/price-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DemoBadge, ProgressBar, StatusBadge, StockAvatar } from "@/components/gain/bits";
import { OrderDialogs, type OrderDialogKind } from "@/components/gain/order-dialogs";
import { EmptyState, FullScreenLoader } from "@/components/feedback/states";
import { SGLogo } from "@/components/brand/sg-logo";
import { useWalletPrompt } from "@/components/wallet/wallet-prompt";
import { shortAddress, explorerAddressUrl, explorerTxUrl } from "@/lib/chains";
import { ExternalLink } from "lucide-react";
import { cn, formatDateTime, formatPercent, formatSignedUSD, formatUSD } from "@/lib/utils";

export default function GainOrderDetailPage({ params }: { params: { id: string } }) {
  const { orders, stocks, ready, transactions, simulatePrice } = useGainStore();
  const order = orders.find((o) => o.id === params.id);
  const stock = order ? stocks.find((s) => s.id === order.stockId) : undefined;
  const [history, setHistory] = useState<PricePoint[] | null>(null);
  const [dialog, setDialogRaw] = useState<OrderDialogKind>(null);
  const { requireWallet } = useWalletPrompt();
  const setDialog = (k: OrderDialogKind) => { if (k === null || requireWallet()) setDialogRaw(k); };

  useEffect(() => {
    if (order) stockService.getHistory(order.symbol, "1W").then(setHistory);
  }, [order?.symbol]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <FullScreenLoader />;
  if (!order) return <EmptyState title="Order not found" body="It may have been removed. Your other orders are on the Gain Orders page." action={{ label: "Gain Orders", href: "/gain-orders" }} />;

  const current = stock?.price ?? order.entryPrice;
  const open = isOpen(order);
  const triggered = order.status === "triggered";
  const gain = triggered ? order.realizedGain ?? 0 : potentialGain(order.amount, order.entryPrice, order.targetPrice);
  const live = history ? [...history.slice(0, -1), { t: Date.now(), price: triggered ? order.exitPrice ?? current : current }] : null;
  const txns = transactions.filter((t) => t.orderId === order.id);

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/gain-orders" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" />Gain Orders</Link>

      <div className="flex flex-wrap items-start gap-4">
        <StockAvatar stock={{ symbol: order.symbol }} size={64} />
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-4xl font-bold sm:text-5xl">{order.symbol}</h1>
            <StatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-sm text-muted">{order.amount} shares, created {formatDateTime(order.createdAt)}</p>
          {order.walletAddress && (
            <p className="mt-1 text-sm text-muted">Signed by <a href={explorerAddressUrl(order.walletAddress)} target="_blank" rel="noreferrer" className="font-semibold text-fg tabular hover:text-primary">{shortAddress(order.walletAddress)}</a></p>
          )}
          {order.onChainOrderId && (
            <p className="mt-1 text-sm text-muted">
              <OnChainStatus id={order.onChainOrderId} contract={order.onChainContract} />
            </p>
          )}
          {order.txHash && (
            <p className="mt-1 text-sm">
              <a
                href={explorerTxUrl(order.txHash)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                View on Explorer <ExternalLink className="h-3 w-3" />
              </a>
            </p>
          )}
        </div>
        {open && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setDialog("target")}><Pencil className="h-4 w-4" />Edit target</Button>
            <Button variant="outline" size="sm" onClick={() => setDialog("amount")}><Layers className="h-4 w-4" />Amount</Button>
            <Button variant="ghost" size="sm" onClick={() => setDialog("cancel")}><X className="h-4 w-4" />Cancel</Button>
          </div>
        )}
      </div>

      {triggered && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-6 flex items-center gap-4 rounded-3xl border border-primary/40 bg-primary/[0.07] p-5">
          <SGLogo size={48} duration={3} />
          <div className="flex-1">
            <p className="font-display text-lg font-semibold">Gain realized</p>
            <p className="text-sm text-muted">Take profit filled at {formatUSD(order.exitPrice ?? 0)} on {formatDateTime(order.triggeredAt!)}.</p>
          </div>
          <p className="font-display text-2xl font-bold text-primary tabular">{formatSignedUSD(gain)}</p>
        </motion.div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Metric k={triggered ? "Exit price" : "Current price"} v={formatUSD(triggered ? order.exitPrice ?? 0 : current)} live={open} />
        <Metric k="Entry price" v={formatUSD(order.entryPrice)} />
        <Metric k="Target price" v={formatUSD(order.targetPrice)} accent />
        <Metric k="Distance to target" v={open ? formatPercent(distanceToTarget(current, order.targetPrice)) : "—"} />
        <Metric k="Target gain" v={formatPercent(order.targetPercentage, 1)} accent />
        <Metric k={triggered ? "Realized gain" : "Estimated profit"} v={formatSignedUSD(gain)} accent />
      </div>

      {open && (
        <div className="mt-4 rounded-2xl border border-border bg-surface p-5">
          <div className="mb-2 flex justify-between text-xs text-muted tabular"><span>Entry {formatUSD(order.entryPrice)}</span><span>Target {formatUSD(order.targetPrice)}</span></div>
          <ProgressBar value={progressToTarget(order.entryPrice, current, order.targetPrice)} />
          <p className="mt-2 text-xs text-muted">Estimated proceeds at target: {formatUSD(estimatedProceeds(order.amount, order.targetPrice))}. Prices can move either way; the target may not be reached.</p>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>{order.symbol}, past week</CardTitle></CardHeader>
          <CardContent>{live ? <PriceChart data={live} range="1W" target={order.targetPrice} entry={order.entryPrice} height={300} /> : <Skeleton className="h-[300px] w-full" />}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Order timeline</CardTitle></CardHeader>
          <CardContent><Timeline order={order} /></CardContent>
        </Card>
      </div>

      {txns.length > 0 && (
        <Card className="mt-6">
          <CardHeader><CardTitle>Transactions</CardTitle></CardHeader>
          <ul className="divide-y divide-border/60 px-5 pb-3 text-sm">
            {txns.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span className="font-semibold">{t.type === "take_profit" ? "Take profit" : "Buy"} {t.shares} at {formatUSD(t.price)}</span>
                <span className="flex items-center gap-2 text-muted">{formatUSD(t.total)} {t.simulated && <DemoBadge />}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {open && stockService.canSimulate() && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-border p-4 text-sm">
          <FlaskConical className="h-5 w-5 text-muted" />
          <p className="flex-1 text-muted">Demo controls: move the simulated {order.symbol} price to see the trigger flow.</p>
          <Button size="sm" variant="outline" onClick={() => simulatePrice(order.symbol, order.targetPrice * 0.99)}>Move near target</Button>
          <Button size="sm" onClick={() => simulatePrice(order.symbol, order.targetPrice * 1.001)}>Reach target</Button>
        </div>
      )}

      <OrderDialogs order={order} kind={dialog} onClose={() => setDialog(null)} />
    </div>
  );
}

function Metric({ k, v, accent, live }: { k: string; v: string; accent?: boolean; live?: boolean }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <p className="flex items-center gap-1.5 text-xs text-muted">{live && <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-primary" />}{k}</p>
      <p className={cn("mt-1 font-display text-xl font-semibold tabular", accent && "text-primary")}>{v}</p>
    </div>
  );
}

function Timeline({ order }: { order: GainOrder }) {
  const t = order.status === "triggered";
  const near = order.status === "target_near";
  const cancelled = order.status === "cancelled";
  const steps: { label: string; done: boolean; current?: boolean; at?: string | null }[] = [
    { label: "Position created", done: true, at: order.createdAt },
    { label: "Gain target set", done: true, at: order.createdAt },
    { label: "Watching market", done: t || near || cancelled, current: order.status === "watching" },
    ...(cancelled
      ? [{ label: "Order cancelled", done: true, at: order.cancelledAt }]
      : [
          { label: "Target reached", done: t, current: near },
          { label: "Take profit triggered", done: t, at: order.triggeredAt },
          { label: "Gain realized", done: t, at: order.triggeredAt },
        ]),
  ];
  return (
    <ol className="relative">
      {steps.map((s, i) => (
        <motion.li key={s.label} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.07 }} className="relative flex gap-3 pb-5 last:pb-0">
          {i < steps.length - 1 && <span className={cn("absolute left-[11px] top-6 h-[calc(100%-12px)] w-px", s.done ? "bg-primary" : "bg-border")} />}
          <span className={cn("relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
            s.done ? "border-primary bg-primary text-primary-fg" : s.current ? "border-primary bg-bg" : "border-border bg-bg")}>
            {s.done ? <Check className="h-3.5 w-3.5" /> : s.current ? <span className="h-2 w-2 animate-pulse-dot rounded-full bg-primary" /> : null}
          </span>
          <div>
            <p className={cn("text-sm font-semibold", !s.done && !s.current && "text-muted")}>{s.label}</p>
            {s.at && s.done && <p className="text-xs text-muted">{formatDateTime(s.at)}</p>}
            {s.current && <p className="text-xs text-primary">In progress</p>}
          </div>
        </motion.li>
      ))}
    </ol>
  );
}
