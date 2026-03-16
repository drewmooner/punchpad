import { createPublicClient, createWalletClient, http, webSocket } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { SDK as ReactivitySDK } from '@somnia-chain/reactivity'
import { SDK as StreamsSDK } from '@somnia-chain/streams'
import { defineChain } from 'viem'
import { config } from './config'

// Define chains
export const somniaTestnet = defineChain({
  id: 50312,
  name: 'Somnia Testnet',
  nativeCurrency: { name: 'STT', symbol: 'STT', decimals: 18 },
  rpcUrls: {
    default: {
      http: [config.somnia.rpcUrl],
      webSocket: [config.somnia.wsUrl],
    },
  },
})

const baseSepolia = defineChain({
  id: 84532,
  name: 'Base Sepolia',
  nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
  rpcUrls: {
    default: {
      http: [config.base.rpcUrl],
      webSocket: [config.base.wsUrl],
    },
  },
})

// Somnia clients
export const somniaPublicClient = createPublicClient({
  chain: somniaTestnet,
  transport: http(config.somnia.rpcUrl),
})

export const somniaWsClient = createPublicClient({
  chain: somniaTestnet,
  transport: webSocket(config.somnia.wsUrl),
})

// Helper to normalize private key (add 0x prefix if missing)
function normalizePrivateKey(key: string): `0x${string}` {
  if (key.startsWith('0x')) {
    return key as `0x${string}`
  }
  return `0x${key}` as `0x${string}`
}

export const relayerAccount = privateKeyToAccount(normalizePrivateKey(config.keys.relayer))
export const platformAccount = privateKeyToAccount(normalizePrivateKey(config.keys.platform))

export const somniaRelayerClient = createWalletClient({
  account: relayerAccount,
  chain: somniaTestnet,
  transport: http(config.somnia.rpcUrl),
})

export const somniaPlatformClient = createWalletClient({
  account: platformAccount,
  chain: somniaTestnet,
  transport: http(config.somnia.rpcUrl),
})

// Base clients
export const basePublicClient = createPublicClient({
  chain: baseSepolia,
  transport: http(config.base.rpcUrl),
})

export const baseWsClient = createPublicClient({
  chain: baseSepolia,
  transport: webSocket(config.base.wsUrl),
})

export const baseRelayerClient = createWalletClient({
  account: relayerAccount,
  chain: baseSepolia,
  transport: http(config.base.rpcUrl),
})

// Reactivity SDK
export const reactivitySDK = new ReactivitySDK({
  public: somniaWsClient,
  wallet: somniaRelayerClient,
})

// Streams SDK
export const streamsSDK = new StreamsSDK({
  public: somniaPublicClient,
  wallet: somniaPlatformClient,
})
