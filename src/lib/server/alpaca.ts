// Server-only Alpaca Market Data client. Runs inside Next.js API routes, so the
// API keys are never sent to the browser.
// Free plan: real-time IEX prices, 200 requests/min. Sign up: https://alpaca.markets
import "server-only";

const BASE = process.env.ALPACA_DATA_URL || "https://data.alpaca.markets";
const KEY = process.env.ALPACA_API_KEY_ID || "";
const SECRET = process.env.ALPACA_API_SECRET_KEY || "";
const FEED = process.env.ALPACA_FEED || "iex"; // "sip" needs a paid plan

export const alpacaConfigured = () => Boolean(KEY && SECRET);

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = `${BASE}${path}?${new URLSearchParams({ ...params, feed: FEED })}`;
  const res = await fetch(url, {
    headers: { "APCA-API-KEY-ID": KEY, "APCA-API-SECRET-KEY": SECRET, accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Alpaca ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<T>;
}

type Bar = { t: string; o: number; h: number; l: number; c: number; v: number };
type Snapshot = { latestTrade?: { p: number; t: string }; dailyBar?: Bar; prevDailyBar?: Bar; minuteBar?: Bar };

export interface LiveQuote { symbol: string; price: number; previousClose: number; time: string | null }

export async function getSnapshots(symbols: string[]): Promise<LiveQuote[]> {
  const raw = await get<Record<string, Snapshot> | { snapshots: Record<string, Snapshot> }>("/v2/stocks/snapshots", { symbols: symbols.join(",") });
  const map: Record<string, Snapshot> = "snapshots" in raw && raw.snapshots ? (raw.snapshots as Record<string, Snapshot>) : (raw as Record<string, Snapshot>);
  return symbols.flatMap((symbol) => {
    const s = map[symbol];
    const price = s?.latestTrade?.p ?? s?.minuteBar?.c ?? s?.dailyBar?.c;
    const prev = s?.prevDailyBar?.c ?? s?.dailyBar?.o;
    if (!price || !prev) return [];
    return [{ symbol, price, previousClose: prev, time: s?.latestTrade?.t ?? null }];
  });
}

const RANGES = {
  "1D": { timeframe: "5Min", days: 5 },
  "1W": { timeframe: "1Hour", days: 9 },
  "1M": { timeframe: "1Day", days: 35 },
  "3M": { timeframe: "1Day", days: 100 },
} as const;
export type Range = keyof typeof RANGES;
export const isRange = (r: string): r is Range => r in RANGES;

export async function getBars(symbol: string, range: Range): Promise<{ t: number; price: number }[]> {
  const { timeframe, days } = RANGES[range];
  const start = new Date(Date.now() - days * 86400000).toISOString();
  const data = await get<{ bars: Record<string, Bar[]> | Bar[] | null }>("/v2/stocks/bars", {
    symbols: symbol, timeframe, start, limit: "10000", adjustment: "split",
  });
  const bars: Bar[] = Array.isArray(data.bars) ? data.bars : (data.bars?.[symbol] ?? []);
  let points = bars.map((b) => ({ t: new Date(b.t).getTime(), price: b.c }));
  if (range === "1D" && points.length) {
    // Keep only the most recent trading day
    const day = (t: number) => new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York" });
    const last = day(points[points.length - 1].t);
    points = points.filter((p) => day(p.t) === last);
  }
  if (range === "1W") points = points.slice(-7 * 8);
  return points;
}
