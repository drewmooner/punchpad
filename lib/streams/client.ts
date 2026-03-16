'use client'

import { SDK } from '@somnia-chain/streams'
import { createPublicClient, http } from 'viem'
import { somniaTestnet } from '../chains'

// Initialize SDK for reading from Data Streams
// Note: Writing requires a wallet client with platform key (backend only)
export function createStreamsSDK() {
  const publicClient = createPublicClient({
    chain: somniaTestnet,
    transport: http(process.env.NEXT_PUBLIC_SOMNIA_RPC || 'https://api.infra.testnet.somnia.network'),
  })

  return new SDK({
    public: publicClient,
    // wallet: undefined - frontend only reads, backend writes
  })
}

// Launch schema - basic token info (no chain-specific data)
// Using uint256 for totalSupply and initialLiquidity to support large token amounts (18 decimals)
// Using uint64 for launchTimestamp (Unix timestamp fits in uint64)
export const LAUNCH_SCHEMA = 'address deployer, address somniaToken, string name, string symbol, uint256 totalSupply, uint256 initialLiquidity, uint64 launchTimestamp'

// Chain deployment schema - maps somniaToken to chain-specific token addresses
// Note: chainId is stored as bytes32 (padded address) to match contract expectations
export const CHAIN_DEPLOYMENT_SCHEMA = 'address somniaToken, bytes32 chainId, address chainTokenAddress'

// Platform wallet address that publishes launch records
// This should be set to your backend's platform wallet address
export const PLATFORM_PUBLISHER = process.env.NEXT_PUBLIC_PLATFORM_PUBLISHER_ADDRESS as `0x${string}` | undefined
