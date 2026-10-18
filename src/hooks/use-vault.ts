"use client";

import { useCallback, useState } from "react";
import { useAccount, useConfig, useWriteContract } from "wagmi";
import { waitForTransactionReceipt, readContract } from "@wagmi/core";
import { decodeEventLog } from "viem";
import {
  ORDER_BOOK,
  LEGACY_VAULT,
  ERC20_ABI,
  chainTokenFor,
  sharesToUnits,
  minimumOut,
  type ChainToken,
} from "@/lib/contracts/orderbook";
import { activeChain } from "@/lib/chains";

type Address = `0x${string}`;

/**
 * Talks to the Stock Gains order book on Robinhood Chain.
 * Your stock tokens are held by the contract until the market pays your target
 * (then you receive USDG) or you cancel (then they come straight back).
 */
export function useVault() {
  const { address } = useAccount();
  const config = useConfig();
  const { writeContractAsync } = useWriteContract();
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Only live when the site runs on the chain the order book was deployed to.
  const book = activeChain.id === ORDER_BOOK.chainId ? ORDER_BOOK.address : null;

  const tokenDecimals = useCallback(
    async (token: ChainToken) => {
      try {
        return Number(await readContract(config, { address: token.address, abi: ERC20_ABI, functionName: "decimals" }));
      } catch {
        return token.decimals;
      }
    },
    [config]
  );

  /** Approves exactly what this order needs, nothing more. */
  const ensureAllowance = useCallback(
    async (token: Address, owner: Address, amount: bigint) => {
      if (!book) throw new Error("The order book isn't deployed yet.");
      const allowance = (await readContract(config, {
        address: token,
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [owner, book],
      })) as bigint;
      if (allowance >= amount) return;
      setStatusMessage("Approve the order book to hold these shares (exact amount only)…");
      const hash = await writeContractAsync({ address: token, abi: ERC20_ABI, functionName: "approve", args: [book, amount] });
      setStatusMessage("Waiting for the approval to confirm…");
      await waitForTransactionReceipt(config, { hash });
    },
    [book, config, writeContractAsync]
  );

  const ensureBalance = useCallback(
    async (token: ChainToken, owner: Address, amount: bigint) => {
      const bal = (await readContract(config, { address: token.address, abi: ERC20_ABI, functionName: "balanceOf", args: [owner] })) as bigint;
      if (bal < amount) throw new Error(`Your wallet doesn't hold enough ${token.symbol} on Robinhood Chain for this order.`);
    },
    [config]
  );

  /** Places a gain order: sell `shares` only if you receive at least shares × target in USDG. */
  const createOrderOnChain = useCallback(
    async (params: { symbol: string; shares: number; targetPriceUSD: number }) => {
      if (!address) throw new Error("Connect your wallet first.");
      if (!book) throw new Error("The order book isn't deployed yet.");
      const token = chainTokenFor(params.symbol);
      if (!token) throw new Error(`${params.symbol} isn't available as a Robinhood Chain stock token yet.`);

      setBusy(true);
      try {
        const decimals = await tokenDecimals(token);
        const amountIn = sharesToUnits(params.shares, decimals);
        const minAmountOut = minimumOut(amountIn, decimals, params.targetPriceUSD);
        if (amountIn === 0n || minAmountOut === 0n) throw new Error("Enter an amount greater than zero.");

        setStatusMessage("Checking your balance…");
        await ensureBalance(token, address, amountIn);
        await ensureAllowance(token.address, address, amountIn);

        setStatusMessage("Confirm the gain order in your wallet…");
        const hash = await writeContractAsync({
          address: book,
          abi: ORDER_BOOK.abi,
          functionName: "createOrder",
          args: [token.address, ORDER_BOOK.usdg, amountIn, minAmountOut, 0n],
        });
        setStatusMessage("Waiting for Robinhood Chain to confirm…");
        const receipt = await waitForTransactionReceipt(config, { hash });
        if (receipt.status !== "success") throw new Error("The transaction failed on-chain.");

        let onChainOrderId: number | null = null;
        for (const log of receipt.logs) {
          if (log.address.toLowerCase() !== book.toLowerCase()) continue;
          try {
            const ev = decodeEventLog({ abi: ORDER_BOOK.abi, data: log.data, topics: log.topics });
            if (ev.eventName === "OrderCreated") {
              onChainOrderId = Number((ev.args as unknown as { id: bigint }).id);
              break;
            }
          } catch {
            /* other event */
          }
        }
        return { onChainOrderId, onChainContract: book, txHash: hash };
      } finally {
        setBusy(false);
        setStatusMessage(null);
      }
    },
    [address, book, config, ensureAllowance, ensureBalance, tokenDecimals, writeContractAsync]
  );

  /** Changes the share amount and/or target of an order you placed in the order book. */
  const updateOrderOnChain = useCallback(
    async (params: { onChainOrderId: number; symbol: string; shares: number; targetPriceUSD: number }) => {
      if (!address) throw new Error("Connect your wallet first.");
      if (!book) throw new Error("The order book isn't deployed yet.");
      const token = chainTokenFor(params.symbol);
      if (!token) throw new Error(`${params.symbol} isn't available on Robinhood Chain.`);

      setBusy(true);
      try {
        const decimals = await tokenDecimals(token);
        const amountIn = sharesToUnits(params.shares, decimals);
        const minAmountOut = minimumOut(amountIn, decimals, params.targetPriceUSD);
        const current = (await readContract(config, {
          address: book,
          abi: ORDER_BOOK.abi,
          functionName: "getOrder",
          args: [BigInt(params.onChainOrderId)],
        })) as { amountIn: bigint };
        if (amountIn > current.amountIn) {
          await ensureBalance(token, address, amountIn - current.amountIn);
          await ensureAllowance(token.address, address, amountIn - current.amountIn);
        }
        setStatusMessage("Confirm the change in your wallet…");
        const hash = await writeContractAsync({
          address: book,
          abi: ORDER_BOOK.abi,
          functionName: "updateOrder",
          args: [BigInt(params.onChainOrderId), amountIn, minAmountOut],
        });
        setStatusMessage("Waiting for Robinhood Chain to confirm…");
        const receipt = await waitForTransactionReceipt(config, { hash });
        if (receipt.status !== "success") throw new Error("The transaction failed on-chain.");
        return { txHash: hash };
      } finally {
        setBusy(false);
        setStatusMessage(null);
      }
    },
    [address, book, config, ensureAllowance, ensureBalance, tokenDecimals, writeContractAsync]
  );

  /**
   * Cancels an order and returns your shares to your wallet.
   * Orders placed in the previous vault (no contract recorded) are cancelled there.
   */
  const cancelOrderOnChain = useCallback(
    async (onChainOrderId: number, contract?: string | null) => {
      if (!address) throw new Error("Connect your wallet first.");
      const useLegacy = !contract || (LEGACY_VAULT.address && contract.toLowerCase() === LEGACY_VAULT.address.toLowerCase());
      const target = (useLegacy ? LEGACY_VAULT.address : (contract as Address)) ?? null;
      if (!target) throw new Error("Couldn't find the contract holding this order.");

      setBusy(true);
      setStatusMessage("Confirm the cancellation in your wallet…");
      try {
        const hash = await writeContractAsync({
          address: target,
          abi: useLegacy ? LEGACY_VAULT.abi : ORDER_BOOK.abi,
          functionName: "cancelOrder",
          args: [BigInt(onChainOrderId)],
        });
        setStatusMessage("Returning your shares…");
        const receipt = await waitForTransactionReceipt(config, { hash });
        if (receipt.status !== "success") throw new Error("The cancellation failed on-chain.");
        return { txHash: hash };
      } finally {
        setBusy(false);
        setStatusMessage(null);
      }
    },
    [address, config, writeContractAsync]
  );

  return {
    busy,
    statusMessage,
    getStockToken: chainTokenFor,
    createOrderOnChain,
    updateOrderOnChain,
    cancelOrderOnChain,
    isVaultConfigured: Boolean(book),
  };
}
