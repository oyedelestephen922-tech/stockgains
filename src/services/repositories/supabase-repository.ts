// Generic Supabase-backed repository. Table schemas live in supabase/migrations.
// Row Level Security restricts every table to the signed-in user's rows.
import { getSupabase } from "@/lib/supabase";
import type { CollectionName, Entity, Repository } from "./types";

const TABLES: Record<CollectionName, string> = {
  positions: "positions",
  gainOrders: "gain_orders",
  transactions: "transactions",
  activity: "activity_logs",
  notifications: "notifications",
  settings: "user_settings",
  snapshots: "portfolio_snapshots",
};

const toSnake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function mapKeys(obj: Record<string, unknown>, fn: (k: string) => string) {
  return Object.fromEntries(Object.entries(obj).map(([k, v]) => [fn(k), v]));
}

const NUMERIC = new Set([
  "amount", "entryPrice", "targetPrice", "targetPercentage", "exitPrice", "realizedGain",
  "shares", "averageCost", "price", "total", "totalValue", "realizedGains", "targetNearThreshold", "defaultGainPreset",
]);

function fromRow<T>(row: Record<string, unknown>): T {
  const out = mapKeys(row, toCamel);
  // Postgres numeric columns arrive as strings; normalise them.
  for (const k of Object.keys(out)) if (NUMERIC.has(k) && out[k] != null) out[k] = Number(out[k]);
  return out as T;
}

export function createSupabaseRepository<T extends Entity>(collection: CollectionName): Repository<T> {
  const table = TABLES[collection];
  return {
    async list(userId) {
      const { data, error } = await getSupabase()
        .from(table)
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false, nullsFirst: false });
      if (error) throw new Error(error.message);
      return (data ?? []).map((r) => fromRow<T>(r));
    },
    async get(id) {
      const { data, error } = await getSupabase().from(table).select("*").eq("id", id).maybeSingle();
      if (error) throw new Error(error.message);
      return data ? fromRow<T>(data) : null;
    },
    async create(item) {
      const { data, error } = await getSupabase()
        .from(table)
        .insert(mapKeys(item as unknown as Record<string, unknown>, toSnake))
        .select()
        .single();
      if (error) throw new Error(error.message);
      return fromRow<T>(data);
    },
    async update(id, patch) {
      const { data, error } = await getSupabase()
        .from(table)
        .update(mapKeys(patch as Record<string, unknown>, toSnake))
        .eq("id", id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return fromRow<T>(data);
    },
    async remove(id) {
      const { error } = await getSupabase().from(table).delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
  };
}
