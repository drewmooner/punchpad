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
  console.log("Deploying Somnia contracts with account:", deployer.address);
  console.log("Network:", currentNetwork.name, "Chain ID:", currentNetwork.chainId.toString());
  console.log("Balance:", ethers.formatEther(balance), "STT");

  // Deploy WSOMI
  const WSOMI = await ethers.getContractFactory("WSOMI");
  const wsomi = await WSOMI.deploy();
  await wsomi.waitForDeployment();
  const wsomiAddress = await wsomi.getAddress();
  console.log("WSOMI deployed to:", wsomiAddress);

  // Deploy UniswapV2Factory
  const UniswapV2Factory = await ethers.getContractFactory("UniswapV2Factory");
  const v2Factory = await UniswapV2Factory.deploy(ethers.ZeroAddress); // feeToSetter
  await v2Factory.waitForDeployment();
  const v2FactoryAddress = await v2Factory.getAddress();
  console.log("UniswapV2Factory deployed to:", v2FactoryAddress);

  // Deploy UniswapV2Router02 (uses WSOMI as WETH)
  const UniswapV2Router02 = await ethers.getContractFactory("UniswapV2Router02");
  const v2Router = await UniswapV2Router02.deploy(v2FactoryAddress, wsomiAddress);
  await v2Router.waitForDeployment();
  const v2RouterAddress = await v2Router.getAddress();
  console.log("UniswapV2Router02 deployed to:", v2RouterAddress);

  // Deploy SomniaFactory
  const protocolWallet = process.env.PROTOCOL_WALLET || deployer.address;
  const SomniaFactory = await ethers.getContractFactory("SomniaFactory");
  const somniaFactory = await SomniaFactory.deploy(
    v2FactoryAddress,
    v2RouterAddress,
    wsomiAddress,
    protocolWallet,
    ethers.ZeroAddress, // tunnel address set after deployment
    deployer.address
  );
  await somniaFactory.waitForDeployment();
  const somniaFactoryAddress = await somniaFactory.getAddress();
  console.log("SomniaFactory deployed to:", somniaFactoryAddress);

  // Deploy SomniaTunnel
  const SomniaTunnel = await ethers.getContractFactory("SomniaTunnel");
  const somniaTunnel = await SomniaTunnel.deploy(somniaFactoryAddress, deployer.address);
  await somniaTunnel.waitForDeployment();
  const somniaTunnelAddress = await somniaTunnel.getAddress();
  console.log("SomniaTunnel deployed to:", somniaTunnelAddress);

  // Update SomniaFactory tunnel address
  await somniaFactory.setSomniaTunnel(somniaTunnelAddress);
  console.log("SomniaFactory tunnel updated");

  console.log("\n=== Somnia Deployment Complete ===");
  console.log("WSOMI:", wsomiAddress);
  console.log("UniswapV2Factory:", v2FactoryAddress);
  console.log("UniswapV2Router02:", v2RouterAddress);
  console.log("SomniaTunnel:", somniaTunnelAddress);
  console.log("SomniaFactory:", somniaFactoryAddress);

  // Update deployments.json
  const deploymentsPath = path.join(__dirname, "../../backend/deployments.json");
  let deployments: any = {};
  if (fs.existsSync(deploymentsPath)) {
    deployments = JSON.parse(fs.readFileSync(deploymentsPath, "utf-8"));
  }

  deployments.somniaTestnet = {
    chainId: 50312,
    contracts: {
      WSOMI: wsomiAddress,
      UniswapV2Factory: v2FactoryAddress,
      UniswapV2Router02: v2RouterAddress,
      SomniaFactory: somniaFactoryAddress,
      SomniaTunnel: somniaTunnelAddress,
    },
  };

  fs.writeFileSync(deploymentsPath, JSON.stringify(deployments, null, 2));
  console.log("\n✅ deployments.json updated");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
