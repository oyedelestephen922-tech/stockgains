// Core domain models. Every screen reads these shapes — never raw literals.

export type StockSector =
  | "Technology"
  | "Semiconductors"
  | "Automotive"
  | "Consumer"
  | "Communication"
  | "Financials";

export interface Stock {
  id: string;
  symbol: string;
  name: string;
  price: number;
  previousClose: number;
  change: number; // absolute change vs previous close
  changePercent: number; // % change vs previous close
  image?: string; // optional logo URL from a market-data provider
  sector: StockSector;
  /** Joined from the user's portfolio when available */
  position?: Position | null;
  /** The user's open gain order for this stock, if any */
  activeOrder?: GainOrder | null;
}

export interface PricePoint {
  t: number; // epoch ms
  price: number;
}

export type GainOrderStatus = "watching" | "target_near" | "triggered" | "cancelled";

export interface GainOrder {
  id: string;
  userId: string;
  stockId: string;
  symbol: string;
  amount: number; // number of shares
  entryPrice: number; // reference price when the order was created
  targetPrice: number;
  targetPercentage: number; // (target - entry) / entry * 100
  status: GainOrderStatus;
  createdAt: string;
  updatedAt: string;
  triggeredAt?: string | null;
  exitPrice?: number | null;
  realizedGain?: number | null;
  cancelledAt?: string | null;
  /** Wallet that signed the order authorization */
  walletAddress?: string | null;
  authorizationSignature?: string | null;
  /** On-chain order ID if created on Robinhood Chain */
  onChainOrderId?: number | null;
  /** Contract holding the order (missing = the previous vault) */
  onChainContract?: string | null;
  /** Transaction hash on Robinhood Chain explorer */
  txHash?: string | null;
}

export interface Position {
  id: string;
  userId: string;
  stockId: string;
  symbol: string;
  shares: number;
  averageCost: number;
  openedAt: string;
}

export type TransactionType = "buy" | "take_profit";

export interface Transaction {
  id: string;
  userId: string;
  orderId?: string | null;
  stockId: string;
  symbol: string;
  type: TransactionType;
  shares: number;
  price: number;
  total: number;
  createdAt: string;
  /** True for anything produced by the mock execution engine */
  simulated: boolean;
}

export type ActivityKind =
  | "order_created"
  | "order_updated"
  | "order_cancelled"
  | "target_near"
  | "gain_triggered"
  | "position_opened"
  | "settings_changed"
  | "signed_in"
  | "wallet_connected";

export interface ActivityLog {
  id: string;
  userId: string;
  kind: ActivityKind;
  message: string;
  symbol?: string | null;
  orderId?: string | null;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  read: boolean;
  orderId?: string | null;
  createdAt: string;
}

export interface PortfolioSnapshot {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  totalValue: number;
  realizedGains: number;
}

export type ThemePreference = "light" | "dark";

export interface UserSettings {
  id: string;
  userId: string;
  theme: ThemePreference;
  notifyOnTrigger: boolean;
  notifyOnTargetNear: boolean;
  targetNearThreshold: number; // % distance considered "near"
  defaultGainPreset: number;
}

/** A user is identified by their connected wallet. No email or password. */
export interface User {
  id: string; // mock mode: lowercase wallet address; Supabase mode: auth user id
  walletAddress: string;
  displayName: string;
  createdAt: string;
  /** Visitor without a connected wallet, browsing the preview */
  isGuest?: boolean;
}

export interface PortfolioSummary {
  totalPosition: number;
  activeOrders: number;
  realizedGains: number;
  potentialGains: number;
  todaysGains: number;
  gainRate: number; // % of finished orders that triggered
}

export interface GainStats {
  totalRealized: number;
  weekly: number;
  monthly: number;
  average: number;
  largest: number;
  triggeredCount: number;
  history: { date: string; gain: number; cumulative: number }[];
}

export type AmountMode = "shares" | "dollars" | "percent";

export interface NewGainOrderInput {
  stockId: string;
  symbol: string;
  shares: number;
  entryPrice: number;
  targetPrice: number;
  walletAddress?: string;
  authorizationSignature?: string;
  onChainOrderId?: number | null;
  onChainContract?: string | null;
  txHash?: string | null;
}
