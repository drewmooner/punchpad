'use client'

import { useAccount, useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { parseEther, getAddress, isAddress } from 'viem'
import { somniaTestnet, baseSepolia } from '../chains'
import { PUNCHPAD_FACTORY_ABI, BASE_TUNNEL_ABI } from '../contracts/abis'
import { getContractAddress } from '../contracts/addresses'

// Convert chain ID to address format (pad to 20 bytes / 40 hex characters)
function chainIdToAddress(chainId: number): `0x${string}` {
  const hexWithoutPrefix = chainId.toString(16).toLowerCase()
  const padded = hexWithoutPrefix.padStart(40, '0')
  const address = `0x${padded}` as `0x${string}`
  
  if (!isAddress(address)) {
    throw new Error(`Invalid address format: ${address}`)
  }
  
  return getAddress(address)
}

export function useTunnel() {
  const { address, chainId } = useAccount()
  const { writeContract, data: hash, isPending, error, reset } = useWriteContract()
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  })

  // Lock tokens on Somnia (Somnia → Base)
  const lockForTunnel = async (
    tokenAddress: `0x${string}`, 
    amount: string,
    destinationChainId: number = baseSepolia.id,
    recipient?: `0x${string}`
  ) => {
    if (!address || chainId !== somniaTestnet.id) {
      throw new Error('Please connect wallet and switch to Somnia Testnet')
    }

    const factoryAddress = getContractAddress(somniaTestnet.id, 'PUNCHPAD_FACTORY')
    if (!factoryAddress) {
      throw new Error('Factory address not configured')
    }

    const amountWei = parseEther(amount)
    const destinationChain = chainIdToAddress(destinationChainId)
    const recipientAddress = recipient || address

    writeContract({
      address: factoryAddress,
      abi: PUNCHPAD_FACTORY_ABI,
      functionName: 'lockForTunnel',
      args: [tokenAddress, amountWei, destinationChain, recipientAddress],
      chainId: somniaTestnet.id,
    })
  }

  // Burn tokens on Base (Base → Somnia)
  const burnTokens = async (
    baseTokenAddress: `0x${string}`,
    amount: string,
    destinationChainId: number = somniaTestnet.id,
    recipient?: `0x${string}`
  ) => {
    if (!address || chainId !== baseSepolia.id) {
      throw new Error('Please connect wallet and switch to Base Sepolia')
    }

    const tunnelAddress = getContractAddress(baseSepolia.id, 'BASE_TUNNEL')
    if (!tunnelAddress) {
      throw new Error('Base tunnel address not configured')
    }

    const amountWei = parseEther(amount)
    const destinationChain = chainIdToAddress(destinationChainId)
    const recipientAddress = recipient || address

    writeContract({
      address: tunnelAddress,
      abi: BASE_TUNNEL_ABI,
      functionName: 'burn',
      args: [baseTokenAddress, destinationChain, amountWei, recipientAddress],
      chainId: baseSepolia.id,
    })
  }

  return {
    lockForTunnel,
    burnTokens,
    hash,
    isPending,
    isConfirming,
    isSuccess,
    error,
    reset,
  }
}
