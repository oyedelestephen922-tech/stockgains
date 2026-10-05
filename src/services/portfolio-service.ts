import type { GainOrder, PortfolioSummary, Position, Stock, Transaction } from "@/lib/types";
import { potentialGain } from "@/lib/gain-math";
import { repos } from "./repositories";
import { isOpen } from "./stock-service";

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export const portfolioService = {
  listPositions: (userId: string) => repos.positions.list(userId),
  listTransactions: (userId: string) => repos.transactions.list(userId),

  summarize(stocks: Stock[], positions: Position[], orders: GainOrder[]): PortfolioSummary {
    const price = (stockId: string) => stocks.find((s) => s.id === stockId)?.price ?? 0;
    const open = orders.filter(isOpen);
    const triggered = orders.filter((o) => o.status === "triggered");
    const finished = orders.filter((o) => o.status === "triggered" || o.status === "cancelled");
    const today = startOfToday();
    return {
      totalPosition: positions.reduce((sum, p) => sum + p.shares * price(p.stockId), 0),
      activeOrders: open.length,
      realizedGains: triggered.reduce((s, o) => s + (o.realizedGain ?? 0), 0),
      potentialGains: open.reduce((s, o) => s + potentialGain(o.amount, o.entryPrice, o.targetPrice), 0),
      todaysGains: triggered
        .filter((o) => o.triggeredAt && new Date(o.triggeredAt).getTime() >= today)
        .reduce((s, o) => s + (o.realizedGain ?? 0), 0),
      gainRate: finished.length ? (triggered.length / finished.length) * 100 : 0,
    };
  },

  /** Shares already committed to open orders for one stock */
  committedShares(orders: GainOrder[], stockId: string, excludeOrderId?: string) {
    return orders
      .filter((o) => o.stockId === stockId && isOpen(o) && o.id !== excludeOrderId)
      .reduce((s, o) => s + o.amount, 0);
  },

  transactionsFor(transactions: Transaction[], orderId: string) {
    return transactions.filter((t) => t.orderId === orderId);
  },
};
