// Execution adapter. Stock Gains does NOT place real trades in this codebase.
// Connect a brokerage or on-chain router by implementing `ExecutionEngine`
// and returning it from `getExecutionEngine()`.
// In production, triggering must run server-side (see supabase/functions/gain-watcher).
import type { GainOrder } from "@/lib/types";

export interface ExecutionResult {
  exitPrice: number;
  executedAt: string;
  simulated: boolean;
  reference: string;
}

export interface ExecutionEngine {
  readonly name: string;
  readonly simulated: boolean;
  executeTakeProfit(order: GainOrder, marketPrice: number): Promise<ExecutionResult>;
  placeBuy(symbol: string, shares: number, marketPrice: number): Promise<ExecutionResult>;
}

class MockExecutionEngine implements ExecutionEngine {
  readonly name = "Simulated execution";
  readonly simulated = true;

  async executeTakeProfit(order: GainOrder, marketPrice: number): Promise<ExecutionResult> {
    await new Promise((r) => setTimeout(r, 400));
    return {
      exitPrice: Math.max(marketPrice, order.targetPrice),
      executedAt: new Date().toISOString(),
      simulated: true,
      reference: `SIM-${order.id.slice(-6).toUpperCase()}`,
    };
  }

  async placeBuy(symbol: string, _shares: number, marketPrice: number): Promise<ExecutionResult> {
    await new Promise((r) => setTimeout(r, 300));
    return {
      exitPrice: marketPrice,
      executedAt: new Date().toISOString(),
      simulated: true,
      reference: `SIM-BUY-${symbol}`,
    };
  }
}

let engine: ExecutionEngine | null = null;
export function getExecutionEngine(): ExecutionEngine {
  if (!engine) engine = new MockExecutionEngine();
  return engine;
}
