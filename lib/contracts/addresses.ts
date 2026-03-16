import { somniaTestnet, baseSepolia } from '../chains'
import deployments from '../../backend/deployments.json'

// Type definitions for deployments
type Deployments = typeof deployments
type SomniaContracts = Deployments['somniaTestnet']['contracts']
type BaseContracts = Deployments['baseSepolia']['contracts']

// Contract addresses loaded from deployments.json
export const CONTRACT_ADDRESSES = {
  [somniaTestnet.id]: {
    WSOMI: deployments.somniaTestnet.contracts.WSOMI as `0x${string}`,
    PUNCHPAD_FACTORY: deployments.somniaTestnet.contracts.SomniaFactory as `0x${string}`,
    SOMNIA_FACTORY: deployments.somniaTestnet.contracts.SomniaFactory as `0x${string}`,
    SOMNIA_TUNNEL: deployments.somniaTestnet.contracts.SomniaTunnel as `0x${string}`,
    V2_FACTORY: deployments.somniaTestnet.contracts.UniswapV2Factory as `0x${string}`,
    V2_ROUTER: deployments.somniaTestnet.contracts.UniswapV2Router02 as `0x${string}`,
    PROTOCOL_WALLET: process.env.NEXT_PUBLIC_PROTOCOL_WALLET as `0x${string}` | undefined,
  },
  [baseSepolia.id]: {
    BASE_TOKEN_FACTORY: deployments.baseSepolia.contracts.BaseTokenFactory as `0x${string}`,
    BASE_TUNNEL: deployments.baseSepolia.contracts.BaseTunnel as `0x${string}`,
  },
} as const

// Helper to get contract address
export function getContractAddress(
  chainId: number,
  contract: keyof typeof CONTRACT_ADDRESSES[typeof somniaTestnet.id] | keyof typeof CONTRACT_ADDRESSES[typeof baseSepolia.id]
): `0x${string}` | undefined {
  return CONTRACT_ADDRESSES[chainId as keyof typeof CONTRACT_ADDRESSES]?.[contract as string] as `0x${string}` | undefined
}
