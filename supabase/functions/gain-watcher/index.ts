// Supabase Edge Function (Deno): the production gain watcher.
//
// In demo mode the browser watches prices. For real use, triggers must fire
// even when nobody has the app open, so this function runs on a schedule
// (e.g. every minute with Supabase Cron) and does the same job server-side.
//
// Deploy:  supabase functions deploy gain-watcher
// Secrets: supabase secrets set MARKET_DATA_API_KEY=...
//
// TODO before going live:
//   1. Implement fetchPrices() against your market-data provider.
//   2. Implement executeTakeProfit() against your brokerage / router.
//   3. Make the trigger atomic (see the status guard in the update below).
import { createClient } from "jsr:@supabase/supabase-js@2";

type Order = {
  id: string; user_id: string; stock_id: string; symbol: string;
  amount: number; entry_price: number; target_price: number; status: string;
};

async function fetchPrices(symbols: string[]): Promise<Record<string, number>> {
  // Replace with a real quote request, e.g. GET https://provider/quotes?symbols=...
  throw new Error(`fetchPrices not implemented for ${symbols.join(",")}`);
}

async function executeTakeProfit(order: Order, price: number) {
  // Replace with a real sell order. Return the actual fill price.
  return { exitPrice: price, simulated: true };
}

Deno.serve(async () => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: orders, error } = await db
    .from("gain_orders").select("*").in("status", ["watching", "target_near"]);
  if (error) return new Response(error.message, { status: 500 });
  if (!orders?.length) return Response.json({ checked: 0, triggered: 0 });

  const prices = await fetchPrices([...new Set(orders.map((o: Order) => o.symbol))]);
  let triggered = 0;

  for (const o of orders as Order[]) {
    const price = prices[o.symbol];
    if (price === undefined || price < Number(o.target_price)) continue;

    // Claim the order first so two runs can never sell it twice.
    const { data: claimed } = await db.from("gain_orders")
      .update({ status: "triggered", updated_at: new Date().toISOString() })
      .eq("id", o.id).in("status", ["watching", "target_near"]).select().maybeSingle();
    if (!claimed) continue;

    const fill = await executeTakeProfit(o, price);
    const now = new Date().toISOString();
    const gain = (fill.exitPrice - Number(o.entry_price)) * Number(o.amount);

    await db.from("gain_orders").update({
      triggered_at: now, exit_price: fill.exitPrice, realized_gain: gain,
    }).eq("id", o.id);
    await db.from("transactions").insert({
      id: crypto.randomUUID(), user_id: o.user_id, order_id: o.id, stock_id: o.stock_id, symbol: o.symbol,
      type: "take_profit", shares: o.amount, price: fill.exitPrice, total: fill.exitPrice * Number(o.amount),
      simulated: fill.simulated, created_at: now,
    });
    await db.from("activity_logs").insert({
      id: crypto.randomUUID(), user_id: o.user_id, kind: "gain_triggered", symbol: o.symbol, order_id: o.id,
      message: `Gain triggered on ${o.symbol} at $${fill.exitPrice.toFixed(2)}`, created_at: now,
    });
    await db.from("notifications").insert({
      id: crypto.randomUUID(), user_id: o.user_id, order_id: o.id, read: false, created_at: now,
      title: `Gain triggered on ${o.symbol}`, body: `Take-profit filled at $${fill.exitPrice.toFixed(2)}.`,
    });
    triggered++;
  }
  return Response.json({ checked: orders.length, triggered });
});
