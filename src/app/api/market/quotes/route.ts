// GET /api/market/quotes?symbols=AAPL,NVDA  → live prices (server-side, keys hidden)
import { NextResponse } from "next/server";
import { alpacaConfigured, getSnapshots } from "@/lib/server/alpaca";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!alpacaConfigured()) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }
  const symbols = (new URL(req.url).searchParams.get("symbols") ?? "")
    .split(",").map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z.]{1,10}$/.test(s)).slice(0, 50);
  if (!symbols.length) return NextResponse.json({ error: "no_symbols" }, { status: 400 });
  try {
    const quotes = await getSnapshots(symbols);
    return NextResponse.json(
      { provider: "alpaca", quotes },
      // Shared CDN cache: many visitors, few upstream calls
      { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30" } }
    );
  } catch (e) {
    console.error("[quotes]", e);
    return NextResponse.json({ error: "upstream_error" }, { status: 502 });
  }
}
