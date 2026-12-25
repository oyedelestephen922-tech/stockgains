import { HardhatUserConfig, subtask } from "hardhat/config";
import { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } from "hardhat/builtin-tasks/task-names";
import "@nomicfoundation/hardhat-toolbox";
import * as dotenv from "dotenv";

dotenv.config();

const SOLC_VERSION = "0.8.20";

// Use the Solidity compiler bundled in node_modules (npm "solc") instead of
// downloading one, so compiling works offline and behind strict networks.
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD, async (args: { solcVersion: string }, _hre, runSuper) => {
  if (args.solcVersion !== SOLC_VERSION) return runSuper();
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const solc = require("solc");
  return {
    compilerPath: require.resolve("solc/soljson.js"),
    isSolcJs: true,
    version: args.solcVersion,
    longVersion: solc.version().replace(".Emscripten.clang", ""),
  };
});

const rawKey = process.env.DEPLOYER_PRIVATE_KEY?.trim() || "";
const DEPLOYER_PRIVATE_KEY = rawKey
  ? (rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`)
  : "0x0000000000000000000000000000000000000000000000000000000000000001";

const config: HardhatUserConfig = {
  solidity: {
    version: SOLC_VERSION,
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    hardhat: {},
    ink: {
      url: process.env.INK_RPC_URL || "https://rpc-gel.inkonchain.com",
      chainId: 57073,
      accounts: [DEPLOYER_PRIVATE_KEY],
    },
  },
  // Source verification on the Ink explorer (Blockscout, Etherscan-compatible API; no key needed).
  etherscan: {
    apiKey: { ink: process.env.EXPLORER_API_KEY || "blockscout" },
    customChains: [
      {
        network: "ink",
        chainId: 57073,
        urls: {
          apiURL: process.env.EXPLORER_API_URL || "https://explorer.inkonchain.com/api",
          browserURL: "https://explorer.inkonchain.com",
        },
      },
    ],
  },
  // Sourcify: open verification service; the Ink explorer (Blockscout) shows Sourcify-verified code.
  sourcify: { enabled: true },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./cache",
    artifacts: "./artifacts",
  },
};

export default config;
