import { createPublicClient, webSocket } from 'viem'
import { SDK } from '@somnia-chain/reactivity'
import { somniaTestnet } from '@/lib/chains'

// Create WebSocket client for Reactivity (required for subscriptions)
const somniaWsClient = createPublicClient({
  chain: somniaTestnet,
  transport: webSocket('wss://api.infra.testnet.somnia.network/ws'),
})

// Initialize Reactivity SDK
export const reactivitySDK = new SDK({
  public: somniaWsClient,
})
