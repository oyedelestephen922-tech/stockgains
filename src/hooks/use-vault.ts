"use client";

import { useCallback, useState } from "react";
import { useAccount, useConfig, useWriteContract } from "wagmi";
import { waitForTransactionReceipt, readContract } from "@wagmi/core";
import { parseEther, parseUnits, decodeEventLog } from "viem";
import {
  CONTRACT_ADDRESSES,
  CONTRACT_ABIS,
  priceToOnChain,
} from "@/lib/contracts/vault";

export function useVault() {
  const { address } = useAccount();
  const config = useConfig();
  const { writeContractAsync } = useWriteContract();
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const getStockToken = useCallback((symbol: string) => {
    const cleanSym = symbol.toUpperCase().replace(/^T/, "");
    return CONTRACT_ADDRESSES.tokens[cleanSym] ?? null;
  }, []);

  /**
   * Checks if user has given enough allowance to the Vault contract.
   */
  const checkAllowance = useCallback(
    async (tokenAddress: `0x${string}`, owner: `0x${string}`, requiredAmount: bigint) => {
      try {
        const allowance = (await readContract(config, {
          address: tokenAddress,
          abi: CONTRACT_ABIS.erc20,
          functionName: "allowance",
          args: [owner, CONTRACT_ADDRESSES.vault],
        })) as bigint;
        return allowance >= requiredAmount;
      } catch (err) {
        console.warn("Failed to check allowance:", err);
        return false;
      }
    },
    [config]
  );

  /**
   * Approves the Vault contract to spend tokens.
   */
  const approveToken = useCallback(
    async (tokenAddress: `0x${string}`, amount: bigint) => {
      setStatusMessage("Approving token spend in your wallet…");
      const hash = await writeContractAsync({
        address: tokenAddress,
        abi: CONTRACT_ABIS.erc20,
        functionName: "approve",
        args: [CONTRACT_ADDRESSES.vault, amount],
      });
      setStatusMessage("Waiting for approval confirmation…");
      await waitForTransactionReceipt(config, { hash });
      return hash;
    },
    [config, writeContractAsync]
  );

  /**
   * Creates an on-chain take-profit order in StockGainsVault.
   */
  const createOrderOnChain = useCallback(
    async (params: {
      symbol: string;
      shares: number;
      targetPriceUSD: number;
      minAmountOutUSD?: number;
    }) => {
      if (!address) throw new Error("Wallet not connected");

      const token = getStockToken(params.symbol);
      if (!token) {
        throw new Error(`Token contract for ${params.symbol} not found on Robinhood Chain.`);
      }

      setBusy(true);
      try {
        const amountIn = parseEther(params.shares.toString());
        const targetPriceOnChain = priceToOnChain(params.targetPriceUSD);

        // Est 6-decimal USDC minimum out (95% default slippage guard)
        const expectedUSDC = params.shares * params.targetPriceUSD;
        const minOutUSD = params.minAmountOutUSD ?? expectedUSDC * 0.95;
        const minAmountOut = parseUnits(Math.floor(minOutUSD).toString(), 6);

        // 1. Check & handle allowance
        setStatusMessage("Checking token allowance…");
        const hasAllowance = await checkAllowance(token.address, address, amountIn);
        if (!hasAllowance) {
          await approveToken(token.address, amountIn * 100n); // Approve generous buffer
        }

        // 2. Call createOrder on Vault
        setStatusMessage("Confirming take-profit order in your wallet…");
        const hash = await writeContractAsync({
          address: CONTRACT_ADDRESSES.vault,
          abi: CONTRACT_ABIS.vault,
          functionName: "createOrder",
          args: [
            token.address,
            CONTRACT_ADDRESSES.usdc,
            amountIn,
            targetPriceOnChain,
            minAmountOut,
          ],
        });

        setStatusMessage("Waiting for block confirmation on Robinhood Chain…");
        const receipt = await waitForTransactionReceipt(config, { hash });

        // Parse orderId from OrderCreated event
        let onChainOrderId: number | null = null;
        for (const log of receipt.logs) {
          try {
            const decoded = decodeEventLog({
              abi: CONTRACT_ABIS.vault,
              data: log.data,
              topics: log.topics,
            });
            if (decoded.eventName === "OrderCreated" && decoded.args) {
              const args = decoded.args as unknown as { orderId: bigint };
              onChainOrderId = Number(args.orderId);
              break;
            }
          } catch {
            // Not an OrderCreated event, continue
          }
        }

        return { onChainOrderId, txHash: hash };
      } finally {
        setBusy(false);
        setStatusMessage(null);
      }
    },
    [address, getStockToken, checkAllowance, approveToken, writeContractAsync, config]
  );

  /**
   * Cancels an active order on-chain and withdraws deposited tokens.
   */
  const cancelOrderOnChain = useCallback(
    async (onChainOrderId: number) => {
      if (!address) throw new Error("Wallet not connected");

      setBusy(true);
      setStatusMessage("Confirming order cancellation in your wallet…");
      try {
        const hash = await writeContractAsync({
          address: CONTRACT_ADDRESSES.vault,
          abi: CONTRACT_ABIS.vault,
          functionName: "cancelOrder",
          args: [BigInt(onChainOrderId)],
        });

        setStatusMessage("Reclaiming tokens on Robinhood Chain…");
        await waitForTransactionReceipt(config, { hash });
        return { txHash: hash };
      } finally {
        setBusy(false);
        setStatusMessage(null);
      }
    },
    [address, writeContractAsync, config]
  );

  /**
   * Claims free testnet tokens from the faucet for quick testing.
   */
  const claimFaucet = useCallback(
    async (symbol: string, shares: number = 25) => {
      if (!address) throw new Error("Wallet not connected");

      const token = getStockToken(symbol);
      if (!token) throw new Error(`Token ${symbol} not found`);

      setBusy(true);
      setStatusMessage(`Minting ${shares} testnet ${token.symbol}…`);
      try {
        const hash = await writeContractAsync({
          address: token.address,
          abi: CONTRACT_ABIS.erc20,
          functionName: "faucet",
          args: [address, parseEther(shares.toString())],
        });

        setStatusMessage("Waiting for testnet faucet confirmation…");
        await waitForTransactionReceipt(config, { hash });
        return { txHash: hash };
      } finally {
        setBusy(false);
        setStatusMessage(null);
      }
    },
    [address, getStockToken, writeContractAsync, config]
  );

  return {
    busy,
    statusMessage,
    getStockToken,
    createOrderOnChain,
    cancelOrderOnChain,
    claimFaucet,
    isVaultConfigured: Boolean(CONTRACT_ADDRESSES.vault && CONTRACT_ADDRESSES.vault !== "0x0000000000000000000000000000000000000000"),
  };
}
