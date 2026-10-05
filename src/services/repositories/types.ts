export interface Entity {
  id: string;
  userId: string;
}

/** Storage-agnostic CRUD contract. Mock and Supabase both implement this. */
export interface Repository<T extends Entity> {
  list(userId: string): Promise<T[]>;
  get(id: string): Promise<T | null>;
  create(item: T): Promise<T>;
  update(id: string, patch: Partial<T>): Promise<T>;
  remove(id: string): Promise<void>;
}

export type CollectionName =
  | "positions"
  | "gainOrders"
  | "transactions"
  | "activity"
  | "notifications"
  | "settings"
  | "snapshots";
