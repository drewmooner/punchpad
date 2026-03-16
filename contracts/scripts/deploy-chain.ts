import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const signers = await ethers.getSigners();
  if (signers.length === 0) {
    throw new Error("No accounts found. Please set PRIVATE_KEY in .env file");
  }
  const deployer = signers[0];
  const currentNetwork = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Deploying chain contracts with account:", deployer.address);
  console.log("Network:", currentNetwork.name, "Chain ID:", currentNetwork.chainId.toString());
  console.log("Balance:", ethers.formatEther(balance), currentNetwork.chainId === 50312n ? "STT" : "ETH");

  // Only deploy Base contracts (no DEX)
  if (currentNetwork.chainId === 84532n) {
    // Base Sepolia
    console.log("\n=== Deploying Base Contracts ===");
    
    // Deploy BaseTunnel first
    const BaseTunnel = await ethers.getContractFactory("BaseTunnel");
    const baseTunnel = await BaseTunnel.deploy(ethers.ZeroAddress, deployer.address);
    await baseTunnel.waitForDeployment();
    const baseTunnelAddress = await baseTunnel.getAddress();
    console.log("BaseTunnel deployed to:", baseTunnelAddress);

    // Deploy BaseTokenFactory
    const BaseTokenFactory = await ethers.getContractFactory("BaseTokenFactory");
    const baseTokenFactory = await BaseTokenFactory.deploy(baseTunnelAddress, deployer.address);
    await baseTokenFactory.waitForDeployment();
    const baseTokenFactoryAddress = await baseTokenFactory.getAddress();
    console.log("BaseTokenFactory deployed to:", baseTokenFactoryAddress);

    // Set factory address in BaseTunnel
    await baseTunnel.setFactory(baseTokenFactoryAddress);
    console.log("BaseTunnel factory updated");

    console.log("\n=== Base Deployment Complete ===");
    console.log("BaseTokenFactory:", baseTokenFactoryAddress);
    console.log("BaseTunnel:", baseTunnelAddress);

    // Update deployments.json
    const deploymentsPath = path.join(__dirname, "../../backend/deployments.json");
    let deployments: any = {};
    if (fs.existsSync(deploymentsPath)) {
      deployments = JSON.parse(fs.readFileSync(deploymentsPath, "utf-8"));
    }

    deployments.baseSepolia = {
      chainId: 84532,
      contracts: {
        BaseTokenFactory: baseTokenFactoryAddress,
        BaseTunnel: baseTunnelAddress,
      },
    };

    fs.writeFileSync(deploymentsPath, JSON.stringify(deployments, null, 2));
    console.log("\n✅ deployments.json updated");
  } else {
    throw new Error(`Unsupported chain: ${currentNetwork.chainId}. This script is for Base Sepolia (84532)`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
