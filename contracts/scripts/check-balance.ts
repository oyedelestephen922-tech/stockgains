import hre from "hardhat";
const { ethers } = hre;

async function main() {
  const [deployer] = await ethers.getSigners();
  const net = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Network:", net.name, "| Chain ID:", Number(net.chainId));
  console.log("Deployer Address:", deployer.address);
  console.log("Balance:", ethers.formatEther(balance), "HYPE");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
