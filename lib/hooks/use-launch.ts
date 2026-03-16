'use client'

import { useAccount, useWriteContract, useWaitForTransactionReceipt, useReadContract, useBalance } from 'wagmi'
import { parseEther, formatEther, getAddress, isAddress } from 'viem'
import { somniaTestnet, baseSepolia } from '../chains'
import { PUNCHPAD_FACTORY_ABI, WSOMI_ABI } from '../contracts/abis'
import { getContractAddress } from '../contracts/addresses'

// Chain IDs (must match backend)
const CHAIN_IDS = {
  BASE: '0x14A34' as `0x${string}`, // Base Sepolia (84532)
}

// Convert chain ID to address format (pad to 20 bytes / 40 hex characters)
export function chainIdToAddress(chainId: `0x${string}`): `0x${string}` {
  // Remove 0x prefix, pad with zeros to 40 hex characters (20 bytes), then add 0x back
  const hexWithoutPrefix = chainId.slice(2).toLowerCase()
  // Ensure we pad to exactly 40 hex characters (20 bytes)
  const padded = hexWithoutPrefix.padStart(40, '0')
  // Ensure it's exactly 40 characters
  if (padded.length !== 40) {
    throw new Error(`Invalid chain ID address length: expected 40, got ${padded.length}`)
  }
  const address = `0x${padded}` as `0x${string}`
  
  // Validate address format first
  if (!isAddress(address)) {
    throw new Error(`Invalid address format: ${address}`)
  }
  
  // For chain IDs encoded as addresses, we need to ensure proper checksumming
  // Use getAddress to apply EIP-55 checksumming which viem requires
  // This will normalize the address and apply proper checksumming
  return getAddress(address)
}

export function useLaunch() {
  const { address, chainId } = useAccount()
  const { writeContract, data: hash, isPending, error } = useWriteContract()
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  })

  // Check WSOMI allowance
  const { data: allowance } = useReadContract({
    address: getContractAddress(somniaTestnet.id, 'WSOMI'),
    abi: WSOMI_ABI,
    functionName: 'allowance',
    args: address ? [address, getContractAddress(somniaTestnet.id, 'PUNCHPAD_FACTORY')!] : undefined,
    chainId: somniaTestnet.id,
    query: {
      enabled: !!address && !!getContractAddress(somniaTestnet.id, 'WSOMI'),
    },
  })

  // Check WSOMI balance
  const { data: wsomiBalance } = useReadContract({
    address: getContractAddress(somniaTestnet.id, 'WSOMI'),
    abi: WSOMI_ABI,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: somniaTestnet.id,
    query: {
      enabled: !!address && !!getContractAddress(somniaTestnet.id, 'WSOMI'),
    },
  })

  // Check native STT balance (for launch fee)
  const { data: nativeBalance } = useBalance({
    address: address,
    chainId: somniaTestnet.id,
    query: {
      enabled: !!address,
    },
  })

  const approveWSOMI = async (amount: bigint) => {
    if (!address || chainId !== somniaTestnet.id) {
      throw new Error('Please connect wallet and switch to Somnia Testnet')
    }

    const wsomiAddress = getContractAddress(somniaTestnet.id, 'WSOMI')
    const factoryAddress = getContractAddress(somniaTestnet.id, 'PUNCHPAD_FACTORY')

    if (!wsomiAddress || !factoryAddress) {
      throw new Error('Contract addresses not configured')
    }

    // Always approve 1 million WSOMI (or infinite) instead of exact amount
    const approvalAmount = parseEther('1000000') // 1 million WSOMI

    writeContract({
      address: wsomiAddress,
      abi: WSOMI_ABI,
      functionName: 'approve',
      args: [factoryAddress, approvalAmount],
      chainId: somniaTestnet.id,
    })
  }

  const launchToken = async (
    name: string,
    symbol: string,
    supply: string,
    liquidityAmount: string,
    deployerAllocationPercent: string,
    destinationChains: `0x${string}`[] = []
  ) => {
    if (!address || chainId !== somniaTestnet.id) {
      throw new Error('Please connect wallet and switch to Somnia Testnet')
    }

    const factoryAddress = getContractAddress(somniaTestnet.id, 'PUNCHPAD_FACTORY')
    if (!factoryAddress) {
      throw new Error('Factory address not configured')
    }

    const supplyWei = parseEther(supply)
    const liquidityWei = parseEther(liquidityAmount)
    // deployerAllocationPercent is 0-50, convert to uint256
    const deployerAllocation = BigInt(Math.floor(parseFloat(deployerAllocationPercent)))

    // Launch fee is 1 STT (sent as msg.value)
    const launchFee = parseEther('1')

    writeContract({
      address: factoryAddress,
      abi: PUNCHPAD_FACTORY_ABI,
      functionName: 'launch',
      args: [name, symbol, supplyWei, liquidityWei, deployerAllocation, destinationChains],
      value: launchFee,
      chainId: somniaTestnet.id,
    })
  }

  const needsApproval = (liquidityAmount: string): boolean => {
    if (!allowance || !liquidityAmount) return true
    const liquidityWei = parseEther(liquidityAmount)
    return allowance < liquidityWei
  }

  const hasEnoughBalance = (liquidityAmount: string): { hasEnough: boolean; missingWSOMI?: string; missingSTT?: boolean } => {
    if (!wsomiBalance || !nativeBalance || !liquidityAmount) {
      return { hasEnough: false }
    }
    
    const liquidityWei = parseEther(liquidityAmount)
    const launchFee = parseEther('1')
    
    const hasEnoughWSOMI = wsomiBalance >= liquidityWei
    const hasEnoughSTT = nativeBalance.value >= launchFee
    
    if (!hasEnoughWSOMI) {
      const missing = formatEther(liquidityWei - wsomiBalance)
      return { hasEnough: false, missingWSOMI: missing }
    }
    
    if (!hasEnoughSTT) {
      return { hasEnough: false, missingSTT: true }
    }
    
    return { hasEnough: true }
  }

  return {
    approveWSOMI,
    launchToken,
    needsApproval,
    hasEnoughBalance,
    allowance: allowance ? formatEther(allowance) : '0',
    balance: wsomiBalance ? formatEther(wsomiBalance) : '0',
    nativeBalance: nativeBalance ? formatEther(nativeBalance.value) : '0',
    hash,
    isPending,
    isConfirming,
    isSuccess,
    error,
  }
}
