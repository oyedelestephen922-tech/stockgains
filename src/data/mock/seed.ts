// DEMO SEED — creates a sample portfolio for a new mock-mode account.
// Nothing here is real trading history.
import type { ActivityLog, AppNotification, GainOrder, Position, Transaction, UserSettings } from "@/lib/types";
import { MOCK_STOCK_CATALOG } from "./stocks";
import { round2 } from "@/lib/utils";

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const daysAgo = (d: number, h = 0) => new Date(Date.now() - d * 86400000 - h * 3600000).toISOString();

export interface SeedData {
  positions: Position[];
  gainOrders: GainOrder[];
  transactions: Transaction[];
  activity: ActivityLog[];
  notifications: AppNotification[];
  settings: UserSettings[];
}

/**
 * @param priceOf current price lookup, so the sample orders sit sensibly around
 * today's real prices (targets above the market, history below it).
 */
export function buildSeed(userId: string, priceOf: (symbol: string) => number | undefined = () => undefined): SeedData {
  const r = rng(42);
  const bySymbol = Object.fromEntries(MOCK_STOCK_CATALOG.map((s) => [s.symbol, s]));
  const px = (symbol: string) => priceOf(symbol) ?? bySymbol[symbol].basePrice;

  const positions: Position[] = [
    { symbol: "NVDA", shares: 10, cost: round2(px("NVDA") * 0.9) },
    { symbol: "AAPL", shares: 15, cost: round2(px("AAPL") * 0.93) },
    { symbol: "TSLA", shares: 5, cost: round2(px("TSLA") * 0.94) },
    { symbol: "MSFT", shares: 4, cost: round2(px("MSFT") * 0.95) },
    { symbol: "META", shares: 3, cost: round2(px("META") * 0.94) },
  ].map((p, i) => ({
    id: `pos_seed_${i}`,
    userId,
    stockId: bySymbol[p.symbol].id,
    symbol: p.symbol,
    shares: p.shares,
    averageCost: p.cost,
    openedAt: daysAgo(60 - i * 6),
  }));

  // entry just under today's price; every target sits above the market
  const open: [string, number, number, number][] = [
    ["NVDA", 6, round2(px("NVDA") * 0.985), 8],
    ["AAPL", 10, round2(px("AAPL") * 0.99), 5],
    ["META", 2, round2(px("META") * 0.985), 10],
    ["TSLA", 5, round2(px("TSLA") * 0.98), 15],
  ];
  const gainOrders: GainOrder[] = open.map(([symbol, shares, entry, pct], i) => {
    const created = daysAgo(4 - i, 3);
    return {
      id: `ord_seed_open_${i}`,
      userId,
      stockId: bySymbol[symbol].id,
      symbol,
      amount: shares,
      entryPrice: entry,
      targetPrice: round2(entry * (1 + pct / 100)),
      targetPercentage: pct,
      status: "watching",
      createdAt: created,
      updatedAt: created,
    };
  });

  const transactions: Transaction[] = [];
  const activity: ActivityLog[] = [];
  const symbols = ["NVDA", "AAPL", "MSFT", "AMZN", "META", "GOOGL", "COIN", "TSLA"];
  for (let i = 0; i < 14; i++) {
    const symbol = symbols[Math.floor(r() * symbols.length)];
    const base = px(symbol) * (0.82 + r() * 0.14);
    const pct = [5, 5, 8, 10, 10, 12, 15, 20][Math.floor(r() * 8)];
    const shares = Math.max(1, Math.round(r() * 8));
    const entry = round2(base);
    const target = round2(entry * (1 + pct / 100));
    const exit = round2(target + r() * 0.2);
    const createdDay = 52 - i * 3.6 - r() * 2;
    const trigDay = Math.max(0.2, createdDay - (1 + r() * 4));
    const id = `ord_seed_done_${i}`;
    gainOrders.push({
      id,
      userId,
      stockId: bySymbol[symbol].id,
      symbol,
      amount: shares,
      entryPrice: entry,
      targetPrice: target,
      targetPercentage: pct,
      status: "triggered",
      createdAt: daysAgo(createdDay),
      updatedAt: daysAgo(trigDay),
      triggeredAt: daysAgo(trigDay),
      exitPrice: exit,
      realizedGain: round2((exit - entry) * shares),
    });
    transactions.push({
      id: `txn_seed_${i}`,
      userId,
      orderId: id,
      stockId: bySymbol[symbol].id,
      symbol,
      type: "take_profit",
      shares,
      price: exit,
      total: round2(exit * shares),
      createdAt: daysAgo(trigDay),
      simulated: true,
    });
    activity.push({
      id: `act_seed_${i}`,
      userId,
      kind: "gain_triggered",
      message: `Gain triggered on ${symbol} at $${exit.toFixed(2)} (+${pct}% target)`,
      symbol,
      orderId: id,
      createdAt: daysAgo(trigDay),
    });
  }

  gainOrders.push({
    id: "ord_seed_cancel",
    userId,
    stockId: bySymbol.GOOGL.id,
    symbol: "GOOGL",
    amount: 4,
    entryPrice: round2(px("GOOGL") * 0.95),
    targetPrice: round2(px("GOOGL") * 0.95 * 1.2),
    targetPercentage: 20,
    status: "cancelled",
    createdAt: daysAgo(20),
    updatedAt: daysAgo(12),
    cancelledAt: daysAgo(12),
  });

  gainOrders.slice(0, 4).forEach((o) =>
    activity.push({
      id: `act_open_${o.id}`,
      userId,
      kind: "order_created",
      message: `Gain order set on ${o.symbol}: ${o.amount} shares, target +${o.targetPercentage}%`,
      symbol: o.symbol,
      orderId: o.id,
      createdAt: o.createdAt,
    })
  );

  const notifications: AppNotification[] = [
    {
      id: "ntf_welcome",
      userId,
      title: "Welcome to Stock Gains",
      body: "You're in demo mode. Prices are simulated and no real trades are placed.",
      read: false,
      createdAt: daysAgo(0, 1),
    },
  ];

  const settings: UserSettings[] = [
    {
      id: `set_${userId}`,
      userId,
      theme: "dark",
      notifyOnTrigger: true,
      notifyOnTargetNear: true,
      targetNearThreshold: 2,
      defaultGainPreset: 10,
    },
  ];

  return { positions, gainOrders, transactions, activity, notifications, settings };
}
