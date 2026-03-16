import { ethers } from "hardhat";

async function main() {
  const signers = await ethers.getSigners();
  if (signers.length === 0) {
    throw new Error("No accounts found. Please set PRIVATE_KEY in .env file");
  }
  const deployer = signers[0];
  const currentNetwork = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Network:", currentNetwork.name, "Chain ID:", currentNetwork.chainId.toString());
  console.log("Balance:", ethers.formatEther(balance), currentNetwork.chainId === 50312n ? "STT" : "ETH");
  
  if (balance === 0n) {
    throw new Error(`Account has 0 balance. Please fund ${deployer.address} with ${currentNetwork.chainId === 50312n ? "STT" : "ETH"}`);
  }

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

  // Deploy SomniaFactory first (needed for SomniaTunnel)
  const protocolWallet = process.env.PROTOCOL_WALLET || deployer.address;
  const SomniaFactory = await ethers.getContractFactory("SomniaFactory");
  // Deploy with zero tunnel address first, update after tunnel deployment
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

  // Deploy SomniaTunnel (needs factory address)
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

  // Check if deploying to Base network
  const network = await ethers.provider.getNetwork();
  if (network.chainId === 84532n) { // Base Sepolia
    console.log("\n=== Deploying Base Contracts ===");
    
    // Deploy BaseTunnel first (factory will be set after)
    const BaseTunnel = await ethers.getContractFactory("BaseTunnel");
    const baseTunnel = await BaseTunnel.deploy(ethers.ZeroAddress, deployer.address);
    await baseTunnel.waitForDeployment();
    const baseTunnelAddress = await baseTunnel.getAddress();
    console.log("BaseTunnel deployed to:", baseTunnelAddress);

    // Deploy BaseTokenFactory (needs tunnel address)
    const BaseTokenFactory = await ethers.getContractFactory("BaseTokenFactory");
    const baseTokenFactory = await BaseTokenFactory.deploy(baseTunnelAddress, deployer.address);
    await baseTokenFactory.waitForDeployment();
    const baseTokenFactoryAddress = await baseTokenFactory.getAddress();
    console.log("BaseTokenFactory deployed to:", baseTokenFactoryAddress);

    // Set factory address in BaseTunnel
    await baseTunnel.setFactory(baseTokenFactoryAddress);
    console.log("BaseTunnel factory updated");

    console.log("\n=== Base Deployment Summary ===");
    console.log("BaseTokenFactory:", baseTokenFactoryAddress);
    console.log("BaseTunnel:", baseTunnelAddress);
  }

  console.log("\n=== Full Deployment Summary ===");
  console.log("Somnia Contracts:");
  console.log("  WSOMI:", wsomiAddress);
  console.log("  UniswapV2Factory:", v2FactoryAddress);
  console.log("  UniswapV2Router02:", v2RouterAddress);
  console.log("  SomniaTunnel:", somniaTunnelAddress);
  console.log("  SomniaFactory:", somniaFactoryAddress);
  
  if (currentNetwork.chainId === 84532n) {
    console.log("\nBase Contracts:");
    console.log("  BaseTokenFactory:", await baseTokenFactory.getAddress());
    console.log("  BaseTunnel:", await baseTunnel.getAddress());
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
