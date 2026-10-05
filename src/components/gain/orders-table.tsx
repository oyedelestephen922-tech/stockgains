"use client";
import Link from "next/link";
import { useState } from "react";
import { MoreHorizontal, Pencil, Layers, X, Eye } from "lucide-react";
import type { GainOrder } from "@/lib/types";
import { useGainStore } from "@/store/gain-store";
import { isOpen } from "@/services";
import { potentialGain, progressToTarget } from "@/lib/gain-math";
import { formatDate, formatPercent, formatSignedUSD, formatUSD } from "@/lib/utils";
import { ProgressBar, StatusBadge, StockAvatar } from "./bits";
import { OrderDialogs, type OrderDialogKind } from "./order-dialogs";
import { useWalletPrompt } from "@/components/wallet/wallet-prompt";

export function OrdersTable({ orders }: { orders: GainOrder[] }) {
  const { stocks } = useGainStore();
  const [active, setActive] = useState<{ order: GainOrder; kind: OrderDialogKind } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const { requireWallet } = useWalletPrompt();
  const openDialog = (order: GainOrder, kind: OrderDialogKind) => {
    setMenu(null);
    if (requireWallet()) setActive({ order, kind });
  };
  const priceOf = (o: GainOrder) => stocks.find((s) => s.id === o.stockId)?.price ?? o.entryPrice;

  const Actions = ({ o }: { o: GainOrder }) => (
    <div className="relative">
      <button onClick={() => setMenu(menu === o.id ? null : o.id)} className="rounded-full p-2 text-muted hover:bg-surface-2 hover:text-fg" aria-label={`Actions for ${o.symbol}`}>
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {menu === o.id && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setMenu(null)} />
          <div className="absolute right-0 z-40 mt-1 w-48 overflow-hidden rounded-xl border border-border bg-bg py-1 text-sm shadow-lift">
            <Link href={`/gain-orders/${o.id}`} className="flex items-center gap-2 px-3 py-2 hover:bg-surface"><Eye className="h-4 w-4" />View details</Link>
            {isOpen(o) && (
              <>
                <button onClick={() => openDialog(o, "target")} className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface"><Pencil className="h-4 w-4" />Edit target</button>
                <button onClick={() => openDialog(o, "amount")} className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface"><Layers className="h-4 w-4" />Change amount</button>
                <button onClick={() => openDialog(o, "cancel")} className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface"><X className="h-4 w-4" />Cancel order</button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted">
              {["Stock", "Amount", "Entry", "Current", "Target", "Target gain", "Potential gain", "Status", "Created", ""].map((h) => (
                <th key={h} className="whitespace-nowrap px-4 py-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const price = priceOf(o);
              const gain = o.status === "triggered" ? o.realizedGain ?? 0 : potentialGain(o.amount, o.entryPrice, o.targetPrice);
              return (
                <tr key={o.id} className="border-b border-border/60 transition-colors last:border-0 hover:bg-surface-2/50">
                  <td className="px-4 py-3">
                    <Link href={`/gain-orders/${o.id}`} className="flex items-center gap-3 font-semibold hover:text-primary">
                      <StockAvatar stock={{ symbol: o.symbol }} size={34} />{o.symbol}
                    </Link>
                  </td>
                  <td className="px-4 py-3 tabular">{o.amount}</td>
                  <td className="px-4 py-3 tabular">{formatUSD(o.entryPrice)}</td>
                  <td className="px-4 py-3 tabular">{o.status === "triggered" ? formatUSD(o.exitPrice ?? 0) : formatUSD(price)}</td>
                  <td className="px-4 py-3 tabular">
                    <div className="w-28">
                      <span className="font-semibold">{formatUSD(o.targetPrice)}</span>
                      {isOpen(o) && <div className="mt-1.5"><ProgressBar value={progressToTarget(o.entryPrice, price, o.targetPrice)} /></div>}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold text-primary tabular">{formatPercent(o.targetPercentage, 1)}</td>
                  <td className="px-4 py-3 font-semibold tabular">{formatSignedUSD(gain)}</td>
                  <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                  <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(o.createdAt)}</td>
                  <td className="px-2 py-3"><Actions o={o} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile / tablet cards */}
      <ul className="divide-y divide-border lg:hidden">
        {orders.map((o) => {
          const price = priceOf(o);
          const gain = o.status === "triggered" ? o.realizedGain ?? 0 : potentialGain(o.amount, o.entryPrice, o.targetPrice);
          return (
            <li key={o.id} className="p-4">
              <div className="flex items-center gap-3">
                <Link href={`/gain-orders/${o.id}`} className="flex flex-1 items-center gap-3">
                  <StockAvatar stock={{ symbol: o.symbol }} size={38} />
                  <div>
                    <p className="font-semibold">{o.symbol} <span className="font-normal text-muted">{o.amount} sh</span></p>
                    <p className="text-xs text-muted">Target {formatUSD(o.targetPrice)} ({formatPercent(o.targetPercentage, 1)})</p>
                  </div>
                </Link>
                <div className="text-right">
                  <p className="font-semibold text-primary tabular">{formatSignedUSD(gain)}</p>
                  <StatusBadge status={o.status} />
                </div>
                <Actions o={o} />
              </div>
              {isOpen(o) && (
                <div className="mt-3">
                  <ProgressBar value={progressToTarget(o.entryPrice, price, o.targetPrice)} />
                  <p className="mt-1 text-xs text-muted tabular">Now {formatUSD(price)}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <OrderDialogs order={active?.order ?? null} kind={active?.kind ?? null} onClose={() => setActive(null)} />
    </>
  );
}
