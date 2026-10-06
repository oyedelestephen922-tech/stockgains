import StockGainsVaultAbi from "./StockGainsVault.json";
import MockERC20Abi from "./MockERC20.json";
import MockPriceOracleAbi from "./MockPriceOracle.json";
import MockSwapRouterAbi from "./MockSwapRouter.json";
import deployedConfig from "./deployed-addresses.json";

export const CONTRACT_ADDRESSES = {
  vault: deployedConfig.vault as `0x${string}`,
  oracle: deployedConfig.oracle as `0x${string}`,
  router: deployedConfig.router as `0x${string}`,
  usdc: deployedConfig.usdc as `0x${string}`,
  tokens: deployedConfig.tokens as Record<string, { symbol: string; name: string; address: `0x${string}` }>,
};

export const CONTRACT_ABIS = {
  vault: StockGainsVaultAbi,
  erc20: MockERC20Abi,
  oracle: MockPriceOracleAbi,
  router: MockSwapRouterAbi,
} as const;

export const PRICE_DECIMALS = 8;

export function priceToOnChain(priceUSD: number): bigint {
  return BigInt(Math.round(priceUSD * 10 ** PRICE_DECIMALS));
}

export function onChainToPrice(priceBigInt: bigint): number {
  return Number(priceBigInt) / 10 ** PRICE_DECIMALS;
}
