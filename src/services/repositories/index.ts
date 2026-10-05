import { config } from "@/lib/config";
import type {
  ActivityLog, AppNotification, GainOrder, PortfolioSnapshot, Position, Transaction, UserSettings,
} from "@/lib/types";
import { createMockRepository } from "./mock-repository";
import { createSupabaseRepository } from "./supabase-repository";
import type { CollectionName, Entity, Repository } from "./types";

function make<T extends Entity>(name: CollectionName): Repository<T> {
  return config.dataMode === "supabase" ? createSupabaseRepository<T>(name) : createMockRepository<T>(name);
}

export const repos = {
  positions: make<Position>("positions"),
  gainOrders: make<GainOrder>("gainOrders"),
  transactions: make<Transaction>("transactions"),
  activity: make<ActivityLog>("activity"),
  notifications: make<AppNotification>("notifications"),
  settings: make<UserSettings>("settings"),
  snapshots: make<PortfolioSnapshot>("snapshots"),
};
