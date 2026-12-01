// DEMO STORAGE — persists to localStorage so the demo survives refreshes.
// This is a development stand-in for the database, not a production store.
import { buildSeed } from "@/data/mock/seed";
import { getMarketDataProvider } from "@/services/providers/market-data";
import type { CollectionName, Entity, Repository } from "./types";

type DB = Record<CollectionName, Entity[]>;
// v3: wallets no longer get sample data; older stored data (which may hold samples) is discarded
const KEY = (userId: string) => `gs:db:v3:${userId}`;
const memory = new Map<string, DB>();

function load(userId: string): DB {
  const cached = memory.get(userId);
  if (cached) return cached;
  let db: DB | null = null;
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY(userId)) : null;
    if (raw) db = JSON.parse(raw) as DB;
  } catch {
    db = null;
  }
  if (!db) {
    const market = getMarketDataProvider();
    const seed = buildSeed(userId, (s) => market.priceOf(s));
    // Only the guest preview gets the sample portfolio. A connected wallet starts empty,
    // so nobody mistakes invented positions or gains for their own.
    db = (userId === "guest"
      ? { ...seed, snapshots: [] }
      : { positions: [], gainOrders: [], transactions: [], activity: [], notifications: [], settings: seed.settings, snapshots: [] }) as unknown as DB;
  }
  memory.set(userId, db);
  persist(userId);
  return db;
}

function persist(userId: string) {
  try {
    const db = memory.get(userId);
    if (db && typeof window !== "undefined") window.localStorage.setItem(KEY(userId), JSON.stringify(db));
  } catch {
    /* storage full or unavailable — keep in memory */
  }
}

function findOwner(id: string): [string, DB] | null {
  for (const [userId, db] of memory) {
    for (const col of Object.values(db)) if (col.some((e) => e.id === id)) return [userId, db];
  }
  return null;
}

export function createMockRepository<T extends Entity>(collection: CollectionName): Repository<T> {
  return {
    async list(userId) {
      return [...(load(userId)[collection] as T[])];
    },
    async get(id) {
      const owner = findOwner(id);
      if (!owner) return null;
      return ((owner[1][collection] as T[]).find((e) => e.id === id) ?? null) as T | null;
    },
    async create(item) {
      const db = load(item.userId);
      (db[collection] as T[]).unshift(item);
      persist(item.userId);
      return item;
    },
    async update(id, patch) {
      const owner = findOwner(id);
      if (!owner) throw new Error(`Record ${id} was not found.`);
      const [userId, db] = owner;
      const list = db[collection] as T[];
      const i = list.findIndex((e) => e.id === id);
      if (i < 0) throw new Error(`Record ${id} was not found.`);
      list[i] = { ...list[i], ...patch };
      persist(userId);
      return list[i];
    },
    async remove(id) {
      const owner = findOwner(id);
      if (!owner) return;
      const [userId, db] = owner;
      (db as Record<string, Entity[]>)[collection] = (db[collection] as T[]).filter((e) => e.id !== id);
      persist(userId);
    },
  };
}

export function resetMockData(userId: string) {
  memory.delete(userId);
  if (typeof window !== "undefined") window.localStorage.removeItem(KEY(userId));
}
