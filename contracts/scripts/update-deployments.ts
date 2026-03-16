import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const network = await ethers.provider.getNetwork();
  const deploymentsPath = path.join(__dirname, "../../backend/deployments.json");
  
  // Read existing deployments
  let deployments: any = {};
  if (fs.existsSync(deploymentsPath)) {
    deployments = JSON.parse(fs.readFileSync(deploymentsPath, "utf-8"));
  }

  // Get deployed contract addresses from Hardhat artifacts
  const artifactsPath = path.join(__dirname, "../artifacts/contracts_src");
  
  if (network.chainId === 50312n) {
    // Somnia Testnet
    const wsomiArtifact = JSON.parse(
      fs.readFileSync(path.join(artifactsPath, "WSOMI.sol/WSOMI.json"), "utf-8")
    );
    const factoryArtifact = JSON.parse(
      fs.readFileSync(path.join(artifactsPath, "SomniaFactory.sol/SomniaFactory.json"), "utf-8")
    );
    const tunnelArtifact = JSON.parse(
      fs.readFileSync(path.join(artifactsPath, "SomniaTunnel.sol/SomniaTunnel.json"), "utf-8")
    );
    const v2FactoryArtifact = JSON.parse(
      fs.readFileSync(path.join(artifactsPath, "UniswapV2Factory.sol/UniswapV2Factory.json"), "utf-8")
    );
    const v2RouterArtifact = JSON.parse(
      fs.readFileSync(path.join(artifactsPath, "UniswapV2Router02.sol/UniswapV2Router02.json"), "utf-8")
    );

    // Note: This script assumes contracts were just deployed
    // In practice, you'd pass addresses as arguments or read from deployment logs
    console.log("Update deployments.json manually with deployed addresses for Somnia");
  } else if (network.chainId === 84532n) {
    // Base Sepolia
    console.log("Update deployments.json manually with deployed addresses for Base");
  }

  console.log("Deployments file location:", deploymentsPath);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
