// GET /api/market/quotes?symbols=NVDA,TSLA  → live xStock prices (Uniswap pools on Ink, server-side)
import { NextResponse } from "next/server";
import { getSnapshots } from "@/lib/server/hyperliquid";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const symbols = (new URL(req.url).searchParams.get("symbols") ?? "")
    .split(",").map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z.]{1,10}$/.test(s)).slice(0, 50);
  if (!symbols.length) return NextResponse.json({ error: "no_symbols" }, { status: 400 });
  try {
    const quotes = await getSnapshots(symbols);
    if (!quotes.length) return NextResponse.json({ error: "no_quotes" }, { status: 502 });
    return NextResponse.json(
      { provider: "ink-uniswap", quotes },
      // Shared CDN cache: many visitors, few upstream calls
      { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30" } }
    );
  } catch (e) {
    console.error("[quotes]", e);
    return NextResponse.json({ error: "upstream_error" }, { status: 502 });
  }
}
