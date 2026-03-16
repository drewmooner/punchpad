'use client'

import { useEffect, useState, useRef } from 'react'
import { useParams } from 'next/navigation'
import { Navbar } from '@/components/navbar'
import { getLaunchWithChains, LaunchRecordWithChains } from '@/lib/streams/queries'
import { formatDistanceToNow } from 'date-fns'
import Link from 'next/link'
import { somniaTestnet, baseSepolia } from '@/lib/chains'
import { getChainName, getExplorerUrl } from '@/lib/utils/chain-names'
import { BuyToken } from '@/components/buy-token'
import { formatEther, erc20Abi, parseEther, keccak256, toBytes, decodeEventLog, encodeFunctionData } from 'viem'
import { useReadContract, useAccount, useWriteContract, useWaitForTransactionReceipt, useBalance } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { getContractAddress } from '@/lib/contracts/addresses'
import { PUNCHPAD_FACTORY_ABI, WSOMI_ABI } from '@/lib/contracts/abis'
import { Droplets, X } from 'lucide-react'
import { reactivitySDK } from '@/lib/reactivity/client'

export default function TokenDetailPage() {
  const params = useParams()
  const tokenAddress = params.address as string
  const [launch, setLaunch] = useState<LaunchRecordWithChains | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null)
  const [showWrapModal, setShowWrapModal] = useState(false)

  const handleCopyAddress = async (address: string) => {
    try {
      await navigator.clipboard.writeText(address)
      setCopiedAddress(address)
      setTimeout(() => setCopiedAddress(null), 2000)
    } catch (err) {
      console.error('Failed to copy address:', err)
    }
  }

  const { address, isConnected } = useAccount()
  const queryClient = useQueryClient()
  const factoryAddress = getContractAddress(somniaTestnet.id, 'PUNCHPAD_FACTORY')
  const subscriptionRef = useRef<any>(null)

  // Read token info from contract to check bonding phase status
  const { data: tokenInfo, refetch: refetchTokenInfo } = useReadContract({
    address: factoryAddress,
    abi: PUNCHPAD_FACTORY_ABI,
    functionName: 'tokenInfo',
    args: tokenAddress ? [tokenAddress as `0x${string}`] : undefined,
    chainId: somniaTestnet.id,
    query: { enabled: !!factoryAddress && !!tokenAddress },
  })

  // Read user's token balance
  const { data: tokenBalance } = useReadContract({
    address: tokenAddress as `0x${string}`,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: somniaTestnet.id,
    query: { enabled: !!tokenAddress && !!address && isConnected },
  })

  useEffect(() => {
    const fetchLaunch = async () => {
      try {
        setIsLoading(true)
        const data = await getLaunchWithChains(tokenAddress)
        if (data) {
          setLaunch(data)
        } else {
          setError('Token not found')
        }
      } catch (err) {
        console.error('Error fetching launch:', err)
        setError('Failed to load token details')
      } finally {
        setIsLoading(false)
      }
    }

    if (tokenAddress) {
      fetchLaunch()
    }
  }, [tokenAddress])

  // Check if bonding phase is active (token exists and not migrated)
  // tokenInfo structure: [exists: bool, migrated: bool, tokensSold: uint256, virtualWSOMI: uint256, virtualTokens: uint256, pair: address]
  const isBondingPhase = tokenInfo 
    ? Array.isArray(tokenInfo) && tokenInfo[0] === true && tokenInfo[1] === false
    : false

  // Subscribe to TokensBought events for real-time progress updates
  // This hook must be called before any early returns to maintain hook order
  useEffect(() => {
    if (!tokenAddress || !factoryAddress || !isBondingPhase) {
      return
    }

    const setupSubscription = async () => {
      try {
        // Calculate event selector for TokensBought
        const tokensBoughtSelector = keccak256(toBytes('TokensBought(address,address,uint256,uint256)'))
        
        // Filter by tokenAddress (first indexed parameter)
        // Addresses in topic filters must be padded to 32 bytes (64 hex chars)
        const tokenAddressLower = tokenAddress.toLowerCase()
        const tokenAddressTopic = `0x${tokenAddressLower.slice(2).padStart(64, '0')}` as `0x${string}`

        console.log('Setting up subscription with:', {
          factoryAddress,
          tokensBoughtSelector,
          tokenAddressTopic,
          originalTokenAddress: tokenAddress,
        })

        const subscription = await reactivitySDK.subscribe({
          ethCalls: [], // Empty array - we'll refetch tokenInfo manually in onData
          eventContractSources: [factoryAddress as `0x${string}`],
          topicOverrides: [
            tokensBoughtSelector, // Event signature (topic 0)
            tokenAddressTopic,   // Filter by tokenAddress (topic 1 - first indexed param)
          ],
          onData: async (data: any) => {
            try {
              console.log('📥 Received event data:', data)
              
              // Decode the event
              const decoded = decodeEventLog({
                abi: PUNCHPAD_FACTORY_ABI,
                data: data.result.data,
                topics: data.result.topics,
              })

              if (decoded.eventName === 'TokensBought') {
                console.log('📥 TokensBought event received:', decoded.args)
                
                // Invalidate and refetch tokenInfo to update progress bar
                queryClient.invalidateQueries({
                  queryKey: ['readContract', {
                    address: factoryAddress,
                    functionName: 'tokenInfo',
                    chainId: somniaTestnet.id,
                  }],
                })
                
                // Also refetch user balance if connected
                if (isConnected && address) {
                  queryClient.invalidateQueries({
                    queryKey: ['readContract', {
                      address: tokenAddress,
                      functionName: 'balanceOf',
                      chainId: somniaTestnet.id,
                    }],
                  })
                }
              }
            } catch (error) {
              console.error('Error handling TokensBought event:', error)
            }
          },
          onError: (error: Error) => {
            console.error('TokensBought subscription error:', {
              error,
              message: error?.message,
              stack: error?.stack,
              name: error?.name,
            })
          },
        })

        subscriptionRef.current = subscription
        console.log(`✅ Subscribed to TokensBought events for token ${tokenAddress}`)
      } catch (error: any) {
        console.error('Failed to subscribe to TokensBought events:', {
          error,
          message: error?.message,
          stack: error?.stack,
          name: error?.name,
        })
      }
    }

    setupSubscription()

    // Cleanup subscription on unmount or when dependencies change
    return () => {
      if (subscriptionRef.current) {
        try {
          subscriptionRef.current.unsubscribe()
          subscriptionRef.current = null
          console.log('Unsubscribed from TokensBought events')
        } catch (error) {
          // Ignore cleanup errors - subscription might already be closed
          console.log('Subscription cleanup error (ignored):', error)
          subscriptionRef.current = null
        }
      }
    }
  }, [tokenAddress, factoryAddress, isBondingPhase, isConnected, address, queryClient])

  if (isLoading) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <main className="px-4 sm:px-6 lg:px-8 py-6">
          <div className="text-center py-12">
            <p className="text-white/70">Loading token details...</p>
          </div>
        </main>
      </div>
    )
  }

  if (error || !launch) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <main className="px-4 sm:px-6 lg:px-8 py-6">
          <div className="bg-red-500/10 border border-gray-500/30 rounded-lg p-4">
            <p className="text-white text-sm">{error || 'Token not found'}</p>
          </div>
        </main>
      </div>
    )
  }

  const VIRTUAL_TOKEN_RESERVE = parseEther('1000000') // 1,000,000 tokens
  
  // Calculate progress for display
  const tokensSold = tokenInfo && Array.isArray(tokenInfo) ? tokenInfo[2] as bigint : BigInt(0)
  const virtualTokens = tokenInfo && Array.isArray(tokenInfo) ? tokenInfo[4] as bigint : VIRTUAL_TOKEN_RESERVE
  // Progress should be calculated against total reserve, not remaining
  const progressPercent = VIRTUAL_TOKEN_RESERVE > BigInt(0) 
    ? Number((tokensSold * BigInt(10000)) / VIRTUAL_TOKEN_RESERVE) / 100
    : 0

  const formatNumber = (value: bigint | string | number): string => {
    const num = typeof value === 'bigint' 
      ? parseFloat(formatEther(value))
      : typeof value === 'string'
      ? parseFloat(value)
      : value
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.ceil(num))
  }

  const formatBalance = (value: bigint): string => {
    const num = parseFloat(formatEther(value))
    // Format with commas and reasonable decimal places
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(num)
  }

  const tokensSoldFormatted = formatNumber(tokensSold)
  const totalTokens = formatNumber(VIRTUAL_TOKEN_RESERVE)
  // virtualTokens is already the remaining amount from the contract
  const virtualTokensFormatted = formatNumber(virtualTokens)

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="px-4 sm:px-6 lg:px-8 py-6 max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-6 flex items-start justify-between">
          <div>
          <Link
            href="/"
              className="text-xs text-white/70 hover:text-white mb-2 inline-block"
          >
            ← Back to Dashboard
          </Link>
            <h1 className="text-2xl font-bold text-white mb-1" style={{ fontFamily: 'Comic Sans MS, cursive' }}>
            {launch.name} ({launch.symbol})
          </h1>
            <p className="text-xs text-white/70">
            Launched {formatDistanceToNow(new Date(Number(launch.launchTimestamp) * 1000), { addSuffix: true })}
          </p>
          </div>
          <button
            onClick={() => setShowWrapModal(true)}
            className="flex items-center gap-2 px-3 py-1.5 bg-black/80 backdrop-blur-sm border border-gray-500/30 rounded-lg text-white hover:bg-gray-500/10 hover:border-orange-500 transition-colors text-sm"
          >
            <Droplets className="w-3.5 h-3.5 text-orange-500" />
            <span className="font-semibold">Faucet</span>
          </button>
        </div>

        {/* Top Row - Two Containers Side by Side */}
        <div className="flex flex-col lg:flex-row gap-4 mb-4">
          {/* Left Container - Token Details */}
          <div className="lg:w-1/2">
            <div className="bg-black/80 backdrop-blur-sm border border-gray-500/30 rounded-2xl p-5">
              <h2 className="text-sm font-semibold text-white mb-4" style={{ fontFamily: 'Comic Sans MS, cursive' }}>
                Token Details
              </h2>
              
              {/* Bonding Progress */}
              {isBondingPhase && (
                <div className="mb-4">
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-white/70">Bonding Progress</span>
                    <span className="text-white font-semibold">{progressPercent.toFixed(2)}%</span>
                  </div>
                  <div className="w-full bg-gray-500/20 rounded-full h-2">
                    <div
                      className="bg-green-500 h-2 rounded-full transition-all"
                      style={{ width: `${Math.min(progressPercent, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-white/70 mt-1.5">
                    <span>{tokensSoldFormatted} / {totalTokens} sold</span>
                    <span>{virtualTokensFormatted} remaining</span>
                  </div>
                </div>
              )}

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                  <span className="text-white/70">Name:</span>
                  <span className="text-white font-medium">{launch.name}</span>
              </div>
              <div className="flex justify-between">
                  <span className="text-white/70">Symbol:</span>
                  <span className="text-white font-medium">{launch.symbol}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-white/70">Deployer:</span>
                  <button
                    onClick={() => handleCopyAddress(launch.deployer)}
                    className="text-white font-mono text-xs hover:text-white/70 transition-colors cursor-pointer"
                    title="Click to copy"
                  >
                    {copiedAddress === launch.deployer ? 'Copied!' : `${launch.deployer.slice(0, 6)}...${launch.deployer.slice(-4)}`}
                  </button>
              </div>
              <div className="flex justify-between">
                  <span className="text-white/70">Initial Liquidity:</span>
                  <span className="text-white font-semibold">{formatEther(launch.initialLiquidity)} WSOMI</span>
                </div>
                {isConnected && tokenBalance !== undefined && (
                  <div className="flex justify-between pt-3 border-t border-gray-500/20">
                    <span className="text-white/70">Your Balance:</span>
                    <span className="text-white font-semibold">{formatBalance(tokenBalance as bigint)} {launch.symbol}</span>
              </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Container - Buy Component */}
          {isBondingPhase && (
            <div className="lg:w-1/2">
              <div className="bg-black/80 backdrop-blur-sm border border-gray-500/30 rounded-2xl p-5">
                <BuyToken 
                  tokenAddress={launch.somniaToken} 
                  tokenName={launch.name}
                  tokenSymbol={launch.symbol}
                  onFaucetClick={() => setShowWrapModal(true)}
                />
              </div>
            </div>
          )}
        </div>

        {/* Bottom Container - Other Info */}
        <div className="bg-black/80 backdrop-blur-sm border border-gray-500/30 rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4" style={{ fontFamily: 'Comic Sans MS, cursive' }}>
            Chain Addresses & Actions
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Chain Addresses */}
            <div>
              <h3 className="text-xs text-white/70 mb-3">Addresses</h3>
              <div className="space-y-3 text-xs">
              {/* Somnia (always present) */}
              <div>
                <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 text-xs font-medium bg-gray-500/20 text-white border border-gray-500/30 rounded">
                    Somnia
                  </span>
                </div>
                  <button
                    onClick={() => handleCopyAddress(launch.somniaToken)}
                    className="text-white font-mono text-xs break-all hover:text-white/70 transition-colors cursor-pointer text-left w-full"
                    title="Click to copy"
                  >
                    {copiedAddress === launch.somniaToken ? 'Copied!' : launch.somniaToken}
                  </button>
                <a
                  href={`https://shannon-explorer.somnia.network/address/${launch.somniaToken}`}
                  target="_blank"
                  rel="noopener noreferrer"
                    className="text-xs text-white/70 hover:text-white hover:underline"
                >
                  View on Explorer →
                </a>
              </div>
              
              {/* All deployed chains */}
              {launch.chainDeployments.map((deployment) => {
                  const chainName = getChainName(deployment.chainId)
                  const explorerUrl = getExplorerUrl(deployment.chainId, deployment.chainTokenAddress)
                
                return (
                  <div key={deployment.chainId}>
                    <div className="flex items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 text-xs font-medium bg-gray-500/20 text-white border border-gray-500/30 rounded">
                        {chainName}
                      </span>
                    </div>
                      <button
                        onClick={() => handleCopyAddress(deployment.chainTokenAddress)}
                        className="text-white font-mono text-xs break-all hover:text-white/70 transition-colors cursor-pointer text-left w-full"
                        title="Click to copy"
                      >
                        {copiedAddress === deployment.chainTokenAddress ? 'Copied!' : deployment.chainTokenAddress}
                      </button>
                      {explorerUrl && (
                      <a
                        href={explorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                          className="text-xs text-white/70 hover:text-white hover:underline"
                      >
                        View on Explorer →
                      </a>
                    )}
                  </div>
                )
              })}
              
              {launch.chainDeployments.length === 0 && (
                  <p className="text-white/70 text-xs">No other chains deployed yet</p>
              )}
          </div>
        </div>

            {/* Actions */}
            <div>
              <h3 className="text-xs text-white/70 mb-3">Actions</h3>
              <div className="space-y-2">
            <Link
              href={`/tunnel?token=${launch.somniaToken}`}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-orange-500 text-black font-semibold rounded-xl hover:bg-orange-600 transition-all text-sm shadow-lg shadow-orange-500/20 hover:shadow-orange-500/30"
            >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
                    <line x1="12" y1="22.08" x2="12" y2="12"/>
                  </svg>
                  Open Tunnel
            </Link>
            <Link
              href={`/swap?token=${launch.somniaToken}`}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-gray-500/20 border border-gray-500/30 text-white font-semibold rounded-xl hover:bg-gray-500/30 hover:border-gray-500/50 transition-all text-sm"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                    <polyline points="7.5 4.21 12 6.81 16.5 4.21"/>
                    <polyline points="7.5 19.79 7.5 14.6 3 12"/>
                    <polyline points="21 12 16.5 14.6 16.5 19.79"/>
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
                    <line x1="12" y1="22.08" x2="12" y2="12"/>
                  </svg>
              DEX Swap
            </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Wrap/Unwrap Modal */}
      {showWrapModal && (
        <WrapUnwrapModal
          onClose={() => setShowWrapModal(false)}
          wsomiAddress={getContractAddress(somniaTestnet.id, 'WSOMI')}
        />
      )}
    </div>
  )
}

// Wrap/Unwrap Modal Component
function WrapUnwrapModal({ onClose, wsomiAddress }: { onClose: () => void; wsomiAddress: `0x${string}` | undefined }) {
  const { address, isConnected, chain } = useAccount()
  const [mode, setMode] = useState<'wrap' | 'unwrap'>('wrap')
  const [amount, setAmount] = useState('')
  const { writeContract, data: hash, isPending, error } = useWriteContract()
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash })

  // Get balances
  const { data: wsomiBalance } = useReadContract({
    address: wsomiAddress,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: somniaTestnet.id,
    query: { enabled: !!wsomiAddress && !!address && isConnected },
  })

  const { data: nativeBalance } = useBalance({
    address: address,
    chainId: somniaTestnet.id,
    query: { enabled: !!address && isConnected },
  })

  const handleWrap = async () => {
    if (!amount || !isConnected || chain?.id !== somniaTestnet.id) {
      alert('Please connect wallet, switch to Somnia Testnet, and enter an amount')
      return
    }

    if (!wsomiAddress) {
      alert('WSOMI address not configured')
      return
    }

    try {
      const sttAmount = parseEther(amount)
      await writeContract({
        address: wsomiAddress,
        abi: WSOMI_ABI,
        functionName: 'deposit',
        value: sttAmount,
        chainId: somniaTestnet.id,
      })
    } catch (err: any) {
      alert(err.message || 'Wrap failed')
    }
  }

  const handleUnwrap = async () => {
    if (!amount || !isConnected || chain?.id !== somniaTestnet.id) {
      alert('Please connect wallet, switch to Somnia Testnet, and enter an amount')
      return
    }

    if (!wsomiAddress) {
      alert('WSOMI address not configured')
      return
    }

    try {
      const wsomiAmount = parseEther(amount)
      // Amount must be multiple of 5000 (exchange rate)
      if (wsomiAmount % BigInt(5000) !== BigInt(0)) {
        alert('Amount must be a multiple of 5000 WSOMI (1 STT = 5000 WSOMI)')
        return
      }

      await writeContract({
        address: wsomiAddress,
        abi: WSOMI_ABI,
        functionName: 'withdraw',
        args: [wsomiAmount],
        chainId: somniaTestnet.id,
      })
    } catch (err: any) {
      alert(err.message || 'Unwrap failed')
    }
  }

  const handleMax = () => {
    if (mode === 'wrap') {
      if (nativeBalance) {
        setAmount(formatEther(nativeBalance.value))
      }
    } else {
      if (wsomiBalance) {
        // Round down to nearest multiple of 5000
        const balance = wsomiBalance as bigint
        const rounded = (balance / BigInt(5000)) * BigInt(5000)
        setAmount(formatEther(rounded))
      }
    }
  }

  useEffect(() => {
    if (isSuccess) {
      setAmount('')
      setTimeout(() => {
        onClose()
      }, 2000)
    }
  }, [isSuccess, onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div className="bg-black/90 backdrop-blur-sm border border-gray-500/30 rounded-lg p-6 max-w-md w-full mx-4 relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-2xl font-bold text-white mb-6">Wrap / Unwrap STT</h2>

        {/* Mode Toggle */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setMode('wrap')}
            className={`flex-1 py-2 px-4 rounded-lg font-semibold transition-colors ${
              mode === 'wrap'
                ? 'bg-orange-500 text-black'
                : 'bg-gray-500/20 text-gray-400 hover:bg-gray-500/30'
            }`}
          >
            Wrap (STT → WSOMI)
          </button>
          <button
            onClick={() => setMode('unwrap')}
            className={`flex-1 py-2 px-4 rounded-lg font-semibold transition-colors ${
              mode === 'unwrap'
                ? 'bg-orange-500 text-black'
                : 'bg-gray-500/20 text-gray-400 hover:bg-gray-500/30'
            }`}
          >
            Unwrap (WSOMI → STT)
          </button>
        </div>

        {mode === 'wrap' ? (
          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm text-gray-400">Amount (STT)</label>
                <button
                  onClick={handleMax}
                  className="text-xs text-orange-500 hover:text-orange-400"
                >
                  Max: {nativeBalance ? formatEther(nativeBalance.value) : '0'} STT
                </button>
              </div>
              <input
                type="number"
                value={amount}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === '' || parseFloat(val) >= 0) {
                    setAmount(val)
                  }
                }}
                className="w-full px-4 py-2 border border-gray-500/30 rounded-lg bg-black/50 text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 transition-colors"
                placeholder="0.0"
                min="0"
              />
              <p className="text-xs text-gray-400 mt-1">
                1 STT = 5000 WSOMI
              </p>
              {amount && (
                <p className="text-xs text-orange-500 mt-1">
                  You will receive: {amount ? (parseFloat(amount) * 5000).toLocaleString() : '0'} WSOMI
                </p>
              )}
            </div>

            <button
              onClick={handleWrap}
              disabled={!isConnected || chain?.id !== somniaTestnet.id || !amount || isPending || isConfirming}
              className="w-full py-3 px-4 bg-orange-500 text-black font-semibold rounded-lg hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isPending || isConfirming ? 'Wrapping...' : 'Wrap STT'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm text-gray-400">Amount (WSOMI)</label>
                <button
                  onClick={handleMax}
                  className="text-xs text-orange-500 hover:text-orange-400"
                >
                  Max: {wsomiBalance ? formatEther(wsomiBalance as bigint) : '0'} WSOMI
                </button>
              </div>
              <input
                type="number"
                value={amount}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === '' || parseFloat(val) >= 0) {
                    setAmount(val)
                  }
                }}
                className="w-full px-4 py-2 border border-gray-500/30 rounded-lg bg-black/50 text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 transition-colors"
                placeholder="0.0"
                min="0"
                step="5000"
              />
              <p className="text-xs text-gray-400 mt-1">
                5000 WSOMI = 1 STT (must be multiple of 5000)
              </p>
              {amount && (
                <p className="text-xs text-orange-500 mt-1">
                  You will receive: {amount ? (parseFloat(amount) / 5000).toFixed(6) : '0'} STT
                </p>
              )}
            </div>

            <button
              onClick={handleUnwrap}
              disabled={!isConnected || chain?.id !== somniaTestnet.id || !amount || isPending || isConfirming || (amount ? parseFloat(amount) % 5000 !== 0 : false)}
              className="w-full py-3 px-4 bg-orange-500 text-black font-semibold rounded-lg hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isPending || isConfirming ? 'Unwrapping...' : 'Unwrap WSOMI'}
            </button>
          </div>
        )}

        {/* Balances */}
        <div className="mt-6 pt-4 border-t border-gray-500/20 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">STT Balance:</span>
            <span className="text-white font-semibold">{nativeBalance ? formatEther(nativeBalance.value) : '0'} STT</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-400">WSOMI Balance:</span>
            <span className="text-white font-semibold">{wsomiBalance ? formatEther(wsomiBalance as bigint) : '0'} WSOMI</span>
          </div>
        </div>

        {error && (
          <div className="mt-4 bg-red-500/10 border border-gray-500/30 rounded-lg p-3">
            <p className="text-red-500 text-sm">
              Error: {error.message || 'Transaction failed'}
            </p>
          </div>
        )}

        {isSuccess && (
          <div className="mt-4 bg-green-500/10 border border-gray-500/30 rounded-lg p-3">
            <p className="text-green-500 text-sm">
              {mode === 'wrap' ? 'Wrap' : 'Unwrap'} successful!
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
