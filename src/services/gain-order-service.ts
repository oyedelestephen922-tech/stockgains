// Business rules for gain orders live here — never inside components.
import type { GainOrder, NewGainOrderInput, Position, Transaction } from "@/lib/types";
import { percentFromTarget } from "@/lib/gain-math";
import { round2, uid } from "@/lib/utils";
import { repos } from "./repositories";
import { getExecutionEngine } from "./providers/execution";
import { activityService, notificationService } from "./activity-service";
import { isOpen } from "./stock-service";

export class GainOrderError extends Error {}

export const gainOrderService = {
  list: (userId: string) => repos.gainOrders.list(userId),
  get: (id: string) => repos.gainOrders.get(id),

  validate(input: { shares: number; targetPrice: number; currentPrice: number; heldShares?: number; committedShares?: number }) {
    if (!(input.shares > 0)) throw new GainOrderError("Enter an amount greater than zero.");
    if (!(input.targetPrice > input.currentPrice))
      throw new GainOrderError("Set a target above the current price so there is a gain to take.");
    if (input.heldShares !== undefined && input.heldShares > 0) {
      const free = input.heldShares - (input.committedShares ?? 0);
      if (input.shares > free + 1e-9)
        throw new GainOrderError(`You have ${round2(free)} shares free for a new gain order.`);
    }
  },

  /**
   * Creates an order. If the user holds no shares, a (simulated) market buy
   * opens the position first — "Buy. Set your gain."
   */
  async create(userId: string, input: NewGainOrderInput, position: Position | null): Promise<GainOrder> {
    const now = new Date().toISOString();
    if (!position) {
      const exec = await getExecutionEngine().placeBuy(input.symbol, input.shares, input.entryPrice);
      const pos: Position = {
        id: uid("pos"),
        userId,
        stockId: input.stockId,
        symbol: input.symbol,
        shares: input.shares,
        averageCost: exec.exitPrice,
        openedAt: now,
      };
      await repos.positions.create(pos);
      await repos.transactions.create({
        id: uid("txn"),
        userId,
        stockId: input.stockId,
        symbol: input.symbol,
        type: "buy",
        shares: input.shares,
        price: exec.exitPrice,
        total: round2(exec.exitPrice * input.shares),
        createdAt: now,
        simulated: exec.simulated,
      });
      await activityService.log(userId, "position_opened", `Opened ${input.shares} ${input.symbol} at $${exec.exitPrice.toFixed(2)}`, { symbol: input.symbol });
    }
    const order: GainOrder = {
      id: uid("ord"),
      userId,
      stockId: input.stockId,
      symbol: input.symbol,
      amount: input.shares,
      entryPrice: input.entryPrice,
      targetPrice: round2(input.targetPrice),
      targetPercentage: round2(percentFromTarget(input.entryPrice, input.targetPrice)),
      status: "watching",
      createdAt: now,
      updatedAt: now,
      walletAddress: input.walletAddress ?? null,
      authorizationSignature: input.authorizationSignature ?? null,
      onChainOrderId: input.onChainOrderId ?? null,
      onChainContract: input.onChainContract ?? null,
      txHash: input.txHash ?? null,
    };
    const saved = await repos.gainOrders.create(order);
    await activityService.log(
      userId,
      "order_created",
      `Gain order set on ${order.symbol}: ${round2(order.amount)} shares, target $${order.targetPrice.toFixed(2)} (+${order.targetPercentage}%)`,
      { symbol: order.symbol, orderId: order.id }
    );
    return saved;
  },

  async updateTarget(order: GainOrder, targetPrice: number, currentPrice: number) {
    if (!isOpen(order)) throw new GainOrderError("Only active gain orders can be edited.");
    this.validate({ shares: order.amount, targetPrice, currentPrice });
    const updated = await repos.gainOrders.update(order.id, {
      targetPrice: round2(targetPrice),
      targetPercentage: round2(percentFromTarget(order.entryPrice, targetPrice)),
      status: "watching",
      updatedAt: new Date().toISOString(),
    });
    await activityService.log(order.userId, "order_updated", `${order.symbol} target moved to $${targetPrice.toFixed(2)}`, { symbol: order.symbol, orderId: order.id });
    return updated;
  },

  async updateAmount(order: GainOrder, shares: number, maxShares: number) {
    if (!isOpen(order)) throw new GainOrderError("Only active gain orders can be edited.");
    if (!(shares > 0)) throw new GainOrderError("Amount must be greater than zero.");
    if (shares > maxShares + 1e-9) throw new GainOrderError(`You can use up to ${round2(maxShares)} shares on this order.`);
    const updated = await repos.gainOrders.update(order.id, { amount: shares, updatedAt: new Date().toISOString() });
    await activityService.log(order.userId, "order_updated", `${order.symbol} order amount set to ${round2(shares)} shares`, { symbol: order.symbol, orderId: order.id });
    return updated;
  },

  async cancel(order: GainOrder) {
    if (!isOpen(order)) throw new GainOrderError("This order is no longer active.");
    const now = new Date().toISOString();
    const updated = await repos.gainOrders.update(order.id, { status: "cancelled", cancelledAt: now, updatedAt: now });
    await activityService.log(order.userId, "order_cancelled", `Cancelled gain order on ${order.symbol}`, { symbol: order.symbol, orderId: order.id });
    return updated;
  },

  async markNear(order: GainOrder, notify: boolean) {
    const updated = await repos.gainOrders.update(order.id, { status: "target_near", updatedAt: new Date().toISOString() });
    await activityService.log(order.userId, "target_near", `${order.symbol} is close to its $${order.targetPrice.toFixed(2)} target`, { symbol: order.symbol, orderId: order.id });
    if (notify) await notificationService.push(order.userId, `${order.symbol} target near`, `Within reach of your $${order.targetPrice.toFixed(2)} gain target.`, order.id);
    return updated;
  },

  /** Executes the take-profit through the execution adapter and books the result. */
  async trigger(order: GainOrder, marketPrice: number, position: Position | null, notify: boolean, onChainFill?: { price: number }) {
    // On-chain orders are filled by the contract; we only record what it actually paid.
    const exec = onChainFill
      ? { exitPrice: onChainFill.price, executedAt: new Date().toISOString(), simulated: false }
      : await getExecutionEngine().executeTakeProfit(order, marketPrice);
    const realized = round2((exec.exitPrice - order.entryPrice) * order.amount);
    const updated = await repos.gainOrders.update(order.id, {
      status: "triggered",
      triggeredAt: exec.executedAt,
      exitPrice: exec.exitPrice,
      realizedGain: realized,
      updatedAt: exec.executedAt,
    });
    const txn: Transaction = {
      id: uid("txn"),
      userId: order.userId,
      orderId: order.id,
      stockId: order.stockId,
      symbol: order.symbol,
      type: "take_profit",
      shares: order.amount,
      price: exec.exitPrice,
      total: round2(exec.exitPrice * order.amount),
      createdAt: exec.executedAt,
      simulated: exec.simulated,
    };
    await repos.transactions.create(txn);
    if (position) {
      const remaining = round2(position.shares - order.amount);
      if (remaining <= 0) await repos.positions.remove(position.id);
      else await repos.positions.update(position.id, { shares: remaining });
    }
    await activityService.log(order.userId, "gain_triggered", `Gain triggered on ${order.symbol} at $${exec.exitPrice.toFixed(2)} (+$${realized.toFixed(2)})`, { symbol: order.symbol, orderId: order.id });
    if (notify) await notificationService.push(order.userId, `Gain triggered on ${order.symbol}`, `Take-profit filled at $${exec.exitPrice.toFixed(2)}${exec.simulated ? " (simulated)" : ""}.`, order.id);
    return { order: updated, transaction: txn, simulated: exec.simulated };
  },
};
