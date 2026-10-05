// GET /api/market/bars?symbol=AAPL&range=1D  → price history for charts
import { NextResponse } from "next/server";
import { alpacaConfigured, getBars, isRange } from "@/lib/server/alpaca";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!alpacaConfigured()) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const q = new URL(req.url).searchParams;
  const symbol = (q.get("symbol") ?? "").toUpperCase();
  const range = q.get("range") ?? "1D";
  if (!/^[A-Z.]{1,10}$/.test(symbol) || !isRange(range)) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  try {
    const points = await getBars(symbol, range);
    const maxAge = range === "1D" ? 60 : 1800;
    return NextResponse.json({ points }, { headers: { "Cache-Control": `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 2}` } });
  } catch (e) {
    console.error("[bars]", e);
    return NextResponse.json({ error: "upstream_error" }, { status: 502 });
  }
}
