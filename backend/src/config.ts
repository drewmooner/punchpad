import dotenv from 'dotenv'
import deployments from '../deployments.json'

dotenv.config()

export const config = {
  somnia: {
    rpcUrl: process.env.SOMNIA_RPC_URL || 'https://api.infra.testnet.somnia.network',
    wsUrl: process.env.SOMNIA_WS_URL || 'wss://api.infra.testnet.somnia.network/ws',
    chainId: 50312,
  },
  base: {
    rpcUrl: process.env.BASE_TESTNET_RPC || process.env.BASE_RPC_URL || 'https://sepolia.base.org',
    wsUrl: process.env.BASE_WS_URL || (process.env.BASE_TESTNET_RPC 
      ? process.env.BASE_TESTNET_RPC.replace('https://', 'wss://')
      : 'wss://sepolia.base.org'),
    chainId: 84532,
  },
  contracts: {
    wsomi: (process.env.WSOMI_ADDRESS || deployments.somniaTestnet.contracts.WSOMI) as `0x${string}`,
    somniaFactory: (process.env.SOMNIA_FACTORY_ADDRESS || deployments.somniaTestnet.contracts.SomniaFactory) as `0x${string}`,
    somniaTunnel: (process.env.SOMNIA_TUNNEL_ADDRESS || deployments.somniaTestnet.contracts.SomniaTunnel) as `0x${string}`,
    baseTokenFactory: (process.env.BASE_TOKEN_FACTORY_ADDRESS || deployments.baseSepolia.contracts.BaseTokenFactory) as `0x${string}`,
    baseTunnel: (process.env.BASE_TUNNEL_ADDRESS || deployments.baseSepolia.contracts.BaseTunnel) as `0x${string}`,
    v2Factory: (process.env.V2_FACTORY_ADDRESS || deployments.somniaTestnet.contracts.UniswapV2Factory) as `0x${string}`,
    v2Router: (process.env.V2_ROUTER_ADDRESS || deployments.somniaTestnet.contracts.UniswapV2Router02) as `0x${string}`,
  },
  keys: {
    relayer: process.env.RELAYER_PRIVATE_KEY || '',
    platform: process.env.PLATFORM_PRIVATE_KEY || '',
  },
  platformPublisher: (process.env.PLATFORM_PUBLISHER_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`,
  // Chains to auto-deploy to on launch (comma-separated: "base,bsc" or "base" or empty "")
  // Can be overridden per-launch via environment or config
  autoDeployChains: (process.env.AUTO_DEPLOY_CHAINS || 'base').split(',').map(c => c.trim().toLowerCase()),
}

// Chain identifiers
export const CHAIN_IDS = {
  BASE: '0x14A34' as `0x${string}`, // Base Sepolia (84532)
  BSC: '0x38' as `0x${string}`, // BSC Mainnet (56)
  BSC_TESTNET: '0x61' as `0x${string}`, // BSC Testnet (97)
  SOMNIA: '0xC4A8' as `0x${string}`, // Somnia Testnet (50312)
}

// Validate required config
if (!config.keys.relayer) {
  throw new Error('RELAYER_PRIVATE_KEY is required')
}
if (!config.keys.platform) {
  throw new Error('PLATFORM_PRIVATE_KEY is required')
}
