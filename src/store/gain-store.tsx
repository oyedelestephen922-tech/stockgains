"use client";
// Central client state. Components read from here and call actions;
// all persistence and business rules are delegated to /services.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type {
  ActivityLog, AppNotification, GainOrder, NewGainOrderInput, PortfolioSummary, Position, Stock, Transaction, UserSettings,
} from "@/lib/types";
import {
  activityService, gainOrderService, isOpen, notificationService, portfolioService, stockService, userService,
} from "@/services";
import type { Quote } from "@/services/providers/market-data";
import { distanceToTarget } from "@/lib/gain-math";
import { isMock } from "@/lib/config";
import { createPublicClient, http } from "viem";
import { activeChain } from "@/lib/chains";
import { ORDER_BOOK, STABLE_DECIMALS } from "@/lib/contracts/orderbook";

const chainClient = createPublicClient({ chain: activeChain, transport: http() });
import { DEFAULT_SETTINGS } from "@/services/user-service";
import { useAuth } from "./auth-provider";
import { useTheme } from "./theme-provider";

export interface TriggerEvent {
  order: GainOrder;
  simulated: boolean;
}

interface GainStore {
  ready: boolean;
  error: string | null;
  stocks: Stock[];
  positions: Position[];
  orders: GainOrder[];
  transactions: Transaction[];
  activity: ActivityLog[];
  notifications: AppNotification[];
  settings: UserSettings | null;
  summary: PortfolioSummary;
  lastTick: number;
  triggerEvent: TriggerEvent | null;
  dismissTrigger: () => void;
  stockBySymbol: (symbol: string) => Stock | undefined;
  createOrder: (input: NewGainOrderInput) => Promise<GainOrder>;
  updateTarget: (order: GainOrder, target: number) => Promise<void>;
  updateAmount: (order: GainOrder, shares: number) => Promise<void>;
  cancelOrder: (order: GainOrder) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  markNotificationsRead: () => Promise<void>;
  simulatePrice: (symbol: string, price: number) => void;
  refresh: () => Promise<void>;
}

const Ctx = createContext<GainStore | null>(null);

const EMPTY_SUMMARY: PortfolioSummary = { totalPosition: 0, activeOrders: 0, realizedGains: 0, potentialGains: 0, todaysGains: 0, gainRate: 0 };

export function GainStoreProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { setTheme } = useTheme();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [orders, setOrders] = useState<GainOrder[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [lastTick, setLastTick] = useState(0);
  const [triggerQueue, setTriggerQueue] = useState<TriggerEvent[]>([]);
  const inFlight = useRef(new Set<string>());

  const loadUserData = useCallback(async (userId: string) => {
    // Guests on a real database have nothing stored yet: show an empty preview.
    if (userId === "guest" && !isMock()) {
      const s: UserSettings = { id: "guest-settings", userId, ...DEFAULT_SETTINGS };
      setPositions([]); setOrders([]); setTransactions([]); setActivity([]); setNotifications([]); setSettings(s);
      return s;
    }
    const [p, o, t, a, n, s] = await Promise.all([
      portfolioService.listPositions(userId),
      gainOrderService.list(userId),
      portfolioService.listTransactions(userId),
      activityService.list(userId),
      notificationService.list(userId),
      userService.getSettings(userId),
    ]);
    setPositions(p);
    setOrders(o);
    setTransactions(t);
    setActivity([...a].sort((x, y) => +new Date(y.createdAt) - +new Date(x.createdAt)));
    setNotifications([...n].sort((x, y) => +new Date(y.createdAt) - +new Date(x.createdAt)));
    setSettings(s);
    return s;
  }, []);

  const refresh = useCallback(async () => {
    if (user) await loadUserData(user.id);
  }, [user, loadUserData]);

  // Initial load
  useEffect(() => {
    if (!user) return;
    let alive = true;
    setReady(false);
    (async () => {
      try {
        const q = await stockService.listQuotes(); // prices first: the sample portfolio is built around them
        if (!alive) return;
        setQuotes(q);
        const s = await loadUserData(user.id);
        if (!alive) return;
        if (s?.theme) setTheme(s.theme);
        setReady(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't load your data.");
        setReady(true);
      }
    })();
    return () => { alive = false; };
  }, [user, loadUserData, setTheme]);

  // Live prices
  useEffect(() => {
    if (!user) return;
    return stockService.subscribe((prices) => {
      setQuotes((qs) =>
        qs.map((q) => {
          const price = prices[q.symbol];
          if (price === undefined) return q;
          const change = price - q.previousClose;
          return { ...q, price, change, changePercent: (change / q.previousClose) * 100 };
        })
      );
      setLastTick(Date.now());
    });
  }, [user]);

  const stocks = useMemo(() => stockService.enrich(quotes, positions, orders), [quotes, positions, orders]);

  // On-chain orders follow the StockGains contract: they show as sold or cancelled only
  // when the contract says so, with the USDG it really paid.
  useEffect(() => {
    if (!user || !ready || !settings) return;
    const book = ORDER_BOOK.address;
    const onChainOpen = orders.filter((o) => isOpen(o) && o.onChainOrderId && o.onChainContract?.toLowerCase() === book?.toLowerCase());
    if (!book || !onChainOpen.length) return;
    let stopped = false;
    const sync = async () => {
      for (const order of onChainOpen) {
        if (stopped || inFlight.current.has(order.id)) continue;
        inFlight.current.add(order.id);
        try {
          const o = (await chainClient.readContract({
            address: book, abi: ORDER_BOOK.abi, functionName: "getOrder", args: [BigInt(order.onChainOrderId!)],
          })) as { status: number; amountOut: bigint };
          if (o.status === 2) {
            const usdc = Number(o.amountOut) / 10 ** STABLE_DECIMALS;
            const position = positions.find((p) => p.stockId === order.stockId) ?? null;
            const { order: done } = await gainOrderService.trigger(order, usdc / order.amount, position, settings.notifyOnTrigger, { price: usdc / order.amount });
            await loadUserData(user.id);
            setTriggerQueue((q) => [...q, { order: done, simulated: false }]);
          } else if (o.status === 3) {
            await gainOrderService.cancel(order);
            await loadUserData(user.id);
          }
        } catch {
          /* network hiccup: try again next round */
        } finally {
          inFlight.current.delete(order.id);
        }
      }
    };
    sync();
    const t = setInterval(sync, 30_000);
    return () => { stopped = true; clearInterval(t); };
  }, [orders, positions, settings, ready, user, loadUserData]);

  // Gain watcher: fills practice (off-chain) orders and flags "target near" for all. On-chain fills come from the contract (above).
  useEffect(() => {
    if (!user || !ready || !settings) return;
    const open = orders.filter(isOpen);
    for (const order of open) {
      const stock = quotes.find((q) => q.id === order.stockId);
      if (!stock || inFlight.current.has(order.id)) continue;
      if (stock.price >= order.targetPrice && !order.onChainOrderId) {
        inFlight.current.add(order.id);
        const position = positions.find((p) => p.stockId === order.stockId) ?? null;
        gainOrderService
          .trigger(order, stock.price, position, settings.notifyOnTrigger)
          .then(async ({ order: done, simulated }) => {
            await loadUserData(user.id);
            setTriggerQueue((q) => [...q, { order: done, simulated }]);
          })
          .finally(() => inFlight.current.delete(order.id));
      } else if (order.status === "watching" && distanceToTarget(stock.price, order.targetPrice) <= settings.targetNearThreshold) {
        inFlight.current.add(order.id);
        gainOrderService
          .markNear(order, settings.notifyOnTargetNear)
          .then(() => loadUserData(user.id))
          .finally(() => inFlight.current.delete(order.id));
      }
    }
  }, [lastTick, orders, quotes, positions, settings, ready, user, loadUserData]);

  const summary = useMemo(
    () => (ready ? portfolioService.summarize(stocks, positions, orders) : EMPTY_SUMMARY),
    [ready, stocks, positions, orders]
  );

  const stockBySymbol = useCallback((symbol: string) => stocks.find((s) => s.symbol.toLowerCase() === symbol.toLowerCase()), [stocks]);

  const requireUser = () => {
    if (!user || user.isGuest) throw new Error("Connect your wallet to manage gain orders.");
    return user;
  };

  const value: GainStore = {
    ready, error, stocks, positions, orders, transactions, activity, notifications, settings, summary, lastTick,
    // Several orders can trigger on one tick; show each confirmation in turn.
    triggerEvent: triggerQueue[0] ?? null,
    dismissTrigger: () => setTriggerQueue((q) => q.slice(1)),
    stockBySymbol,
    async createOrder(input) {
      const u = requireUser();
      const position = positions.find((p) => p.stockId === input.stockId) ?? null;
      const stock = quotes.find((q) => q.id === input.stockId);
      gainOrderService.validate({
        shares: input.shares,
        targetPrice: input.targetPrice,
        currentPrice: stock?.price ?? input.entryPrice,
        heldShares: position?.shares,
        committedShares: portfolioService.committedShares(orders, input.stockId),
      });
      const order = await gainOrderService.create(u.id, input, position);
      await loadUserData(u.id);
      return order;
    },
    async updateTarget(order, target) {
      const u = requireUser();
      const stock = quotes.find((q) => q.id === order.stockId);
      await gainOrderService.updateTarget(order, target, stock?.price ?? order.entryPrice);
      await loadUserData(u.id);
    },
    async updateAmount(order, shares) {
      const u = requireUser();
      const position = positions.find((p) => p.stockId === order.stockId);
      const max = (position?.shares ?? order.amount) - portfolioService.committedShares(orders, order.stockId, order.id);
      await gainOrderService.updateAmount(order, shares, max);
      await loadUserData(u.id);
    },
    async cancelOrder(order) {
      const u = requireUser();
      await gainOrderService.cancel(order);
      await loadUserData(u.id);
    },
    async updateSettings(patch) {
      if (!settings) return;
      if (user?.isGuest && !isMock()) { setSettings({ ...settings, ...patch }); if (patch.theme) setTheme(patch.theme); return; }
      const next = await userService.updateSettings(settings.id, patch);
      setSettings(next);
      if (patch.theme) setTheme(patch.theme);
    },
    async markNotificationsRead() {
      if (!user) return;
      if (!user.isGuest || isMock()) await notificationService.markAllRead(user.id);
      setNotifications((n) => n.map((x) => ({ ...x, read: true })));
    },
    simulatePrice: (symbol, price) => stockService.demoSetPrice(symbol, price),
    refresh,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** For components that may render outside the dashboard (e.g. landing page). */
export function useOptionalGainStore() {
  return useContext(Ctx);
}

export function useGainStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useGainStore must be used inside GainStoreProvider");
  return ctx;
}
