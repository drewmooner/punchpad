'use client'

import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'
import { getChainName } from '@/lib/utils/chain-names'
import { useReadContract } from 'wagmi'
import { somniaTestnet } from '@/lib/chains'
import { getContractAddress } from '@/lib/contracts/addresses'
import { PUNCHPAD_FACTORY_ABI } from '@/lib/contracts/abis'
import { formatEther, parseEther } from 'viem'
import { useSwitchChain, useChainId } from 'wagmi'
import { baseSepolia } from '@/lib/chains'
import { useState } from 'react'

interface Launch {
  somniaToken: string
  baseToken: string // For backward compatibility, will be empty if no Base deployment
  name: string
  symbol: string
  deployer: string
  initialLiquidity: string
  launchTimestamp: number
  txHash: string
  chainDeployments?: Array<{ chainId: string; chainTokenAddress: string }> // Optional for now
}

const VIRTUAL_TOKEN_RESERVE = parseEther('1000000') // 1,000,000 tokens

export function LaunchCard({ launch }: { launch: Launch }) {
  const { switchChain } = useSwitchChain()
  const chainId = useChainId()
  const factoryAddress = getContractAddress(somniaTestnet.id, 'PUNCHPAD_FACTORY')
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null)

  const handleCopyAddress = async (e: React.MouseEvent, address: string) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(address)
      setCopiedAddress(address)
      setTimeout(() => setCopiedAddress(null), 2000)
    } catch (err) {
      console.error('Failed to copy address:', err)
    }
  }

  // Read token info from contract to check bonding phase status
  const { data: tokenInfo } = useReadContract({
    address: factoryAddress,
    abi: PUNCHPAD_FACTORY_ABI,
    functionName: 'tokenInfo',
    args: [launch.somniaToken as `0x${string}`],
    chainId: somniaTestnet.id,
    query: { enabled: !!factoryAddress && !!launch.somniaToken },
  })

  const handleChainSwitch = (e: React.MouseEvent, chainId: string) => {
    e.preventDefault()
    e.stopPropagation()
    
    // Normalize chainId
    const normalized = chainId.toLowerCase().replace(/^0x0+/, '0x') || '0x0'
    const normalizedNoPrefix = normalized.replace('0x', '').toLowerCase()
    const decimalId = parseInt(normalizedNoPrefix || '0', 16)
    
    if (decimalId === 84532 || normalized === '0x14a34') {
      switchChain({ chainId: baseSepolia.id })
    } else if (decimalId === 50312 || normalized === '0xc4a8' || normalized === '0x0c4a8') {
      switchChain({ chainId: somniaTestnet.id })
    }
  }

  // Calculate bonding progress if token info is available
  let progressPercent = 0
  let isBondingPhase = false
  if (tokenInfo) {
    const [exists, migrated, tokensSold] = tokenInfo as [boolean, boolean, bigint]
    isBondingPhase = exists && !migrated
    if (isBondingPhase) {
      progressPercent = (Number(tokensSold) / Number(VIRTUAL_TOKEN_RESERVE)) * 100
    }
  }

  return (
    <Link href={`/token/${launch.somniaToken}`}>
      <div className="bg-black/80 backdrop-blur-sm border border-gray-500/30 rounded-lg p-6 hover:border-orange-500/50 hover:bg-black/90 hover:shadow-lg hover:shadow-orange-500/10 transition-all cursor-pointer">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-xl font-semibold text-white">
              {launch.name}
            </h3>
            <p className="text-sm text-white/70">
              {launch.symbol}
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <span className="px-2 py-1 text-xs font-medium bg-gray-500/20 text-white border border-gray-500/30 rounded">
              Somnia
            </span>
            {launch.chainDeployments && launch.chainDeployments.length > 0 ? (
              launch.chainDeployments.map((deployment) => {
                const chainName = getChainName(deployment.chainId)
                return (
                  <span
                    key={deployment.chainId}
                    className="px-2 py-1 text-xs font-medium bg-gray-500/20 text-white border border-gray-500/30 rounded"
                  >
                    {chainName}
                  </span>
                )
              })
            ) : launch.baseToken ? (
              <span className="px-2 py-1 text-xs font-medium bg-gray-500/20 text-white border border-gray-500/30 rounded">
                Base
              </span>
            ) : null}
          </div>
        </div>

        {/* Bonding Progress Bar */}
        {isBondingPhase && tokenInfo && (
          <div className="mb-4">
            <div className="flex justify-between text-xs mb-1">
              <span className="text-white/70">Bonding Progress</span>
              <span className="text-white">{progressPercent.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-gray-500/20 rounded-full h-2">
              <div
                className="bg-green-500 h-2 rounded-full transition-all"
                style={{ width: `${Math.min(progressPercent, 100)}%` }}
              />
            </div>
          </div>
        )}

        <div className="space-y-2 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-white/70">Deployer:</span>
            <button
              onClick={(e) => handleCopyAddress(e, launch.deployer)}
              className="text-white font-mono text-xs hover:text-white/70 transition-colors cursor-pointer"
              title="Click to copy"
            >
              {copiedAddress === launch.deployer ? 'Copied!' : `${launch.deployer.slice(0, 6)}...${launch.deployer.slice(-4)}`}
            </button>
          </div>
          <div className="flex justify-between">
            <span className="text-white/70">Initial Liquidity:</span>
            <span className="text-white font-semibold">
              {formatEther(BigInt(launch.initialLiquidity))} WSOMI
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/70">Launched:</span>
            <span className="text-white">
              {formatDistanceToNow(new Date(launch.launchTimestamp), { addSuffix: true })}
            </span>
          </div>
        </div>

        {/* Chain Switch Buttons */}
        {launch.chainDeployments && launch.chainDeployments.length > 0 && (
          <div className="mt-4 pt-4 border-t border-gray-500/30 flex gap-2 flex-wrap">
            {launch.chainDeployments.map((deployment) => {
              const chainName = getChainName(deployment.chainId)
              const normalized = deployment.chainId.toLowerCase().replace(/^0x0+/, '0x') || '0x0'
              const normalizedNoPrefix = normalized.replace('0x', '').toLowerCase()
              const decimalId = parseInt(normalizedNoPrefix || '0', 16)
              const isCurrentChain = (decimalId === 84532 && chainId === baseSepolia.id) || 
                                     (decimalId === 50312 && chainId === somniaTestnet.id)
              
              // Determine target chain name (opposite of current if on that chain)
              let targetChainName = chainName
              if (isCurrentChain) {
                // If on Base, show "Switch to Somnia", if on Somnia, show "Switch to Base"
                targetChainName = decimalId === 84532 ? 'Somnia' : 'Base'
              }
              
              return (
                <button
                  key={deployment.chainId}
                  onClick={(e) => {
                    if (isCurrentChain) {
                      // Switch to opposite chain
                      if (decimalId === 84532) {
                        switchChain({ chainId: somniaTestnet.id })
                      } else {
                        switchChain({ chainId: baseSepolia.id })
                      }
                    } else {
                      handleChainSwitch(e, deployment.chainId)
                    }
                  }}
                  className="px-3 py-1 text-xs text-white/70 hover:text-white border border-gray-500/30 rounded hover:bg-gray-500/10 transition-colors"
                >
                  Switch to {targetChainName}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </Link>
  )
}
