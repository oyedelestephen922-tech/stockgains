import hre from "hardhat";
import { INK } from "./lib/ink";
const { ethers } = hre;

async function main() {
  const [deployer] = await ethers.getSigners();
  const net = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Network:", Number(net.chainId) === INK.chainId ? INK.name : net.name, "| Chain ID:", Number(net.chainId));
  console.log("Deployer Address:", deployer.address);
  console.log("Balance:", ethers.formatEther(balance), INK.gas);
  if (Number(net.chainId) !== INK.chainId) console.warn(`⚠ Expected Ink (chain ${INK.chainId}).`);
  if (balance === 0n) console.warn(`⚠ This wallet has no ${INK.gas} on Ink for gas.`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
