// Wallet-side rules: what a user signs to authorise a gain order.
// The signature proves the connected wallet approved this exact order.
// It costs no gas and moves no funds.
import type { NewGainOrderInput } from "@/lib/types";
import { activeChain } from "@/lib/chains";
import { percentFromTarget } from "@/lib/gain-math";

export const walletService = {
  chain: activeChain,

  buildOrderAuthorization(input: NewGainOrderInput, address: string, nonce: string) {
    const pct = percentFromTarget(input.entryPrice, input.targetPrice);
    return [
      "Stock Gains: authorise gain order",
      "",
      `Wallet: ${address}`,
      `Network: ${activeChain.name} (${activeChain.id})`,
      `Stock: ${input.symbol}`,
      `Amount: ${input.shares} shares`,
      `Entry: $${input.entryPrice.toFixed(2)}`,
      `Sell when price reaches: $${input.targetPrice.toFixed(2)} (+${pct.toFixed(1)}%)`,
      "",
      "Prices can move either way; this target may never be reached.",
      "Signing costs no gas and does not move funds.",
      `Nonce: ${nonce}`,
      `Issued: ${new Date().toISOString()}`,
    ].join("\n");
  },

  /** Friendly text for common wallet errors */
  describeError(e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/reject|denied|cancel/i.test(msg)) return "You declined the request in your wallet.";
    if (/chain|network/i.test(msg)) return `Switch your wallet to ${activeChain.name} and try again.`;
    return "The wallet request didn't go through. Check your wallet and try again.";
  },
};
