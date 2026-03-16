'use client'

import { useState, useEffect } from 'react'
import { useAccount, useChainId, useSwitchChain, useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { somniaTestnet, baseSepolia } from '@/lib/chains'
import { useTunnel } from '@/lib/hooks/use-tunnel'
import { getAllLaunchRecords, getLaunchWithChains, LaunchRecordWithChains } from '@/lib/streams/queries'
import { getContractAddress } from '@/lib/contracts/addresses'
import { parseEther, formatEther, erc20Abi } from 'viem'
import { ArrowUpDown, ChevronDown } from 'lucide-react'
import { getChainName } from '@/lib/utils/chain-names'

type ChainDirection = 'somnia-to-base' | 'base-to-somnia'

interface TunnelComponentProps {
  initialTokenAddress?: string
}

export function TunnelComponent({ initialTokenAddress = '' }: TunnelComponentProps) {
  const { address, isConnected } = useAccount()
  const chainId = useChainId()
  const { switchChain } = useSwitchChain()
  const queryClient = useQueryClient()
  const { writeContract, data: approveHash, isPending: isApprovePending, error: approveError, reset: resetApprove } = useWriteContract()
  const { isLoading: isApproveConfirming, isSuccess: isApproveSuccess } = useWaitForTransactionReceipt({ hash: approveHash })
  
  const [direction, setDirection] = useState<ChainDirection>('somnia-to-base')
  const [selectedToken, setSelectedToken] = useState<string>(initialTokenAddress)
  const [amount, setAmount] = useState('')
  const [showTokenSelector, setShowTokenSelector] = useState(false)
  const [showChainSelector, setShowChainSelector] = useState(false)
  const [launches, setLaunches] = useState<LaunchRecordWithChains[]>([])
  const [isLoadingTokens, setIsLoadingTokens] = useState(true)

  const {
    lockForTunnel,
    burnTokens,
    hash,
    isPending,
    isConfirming,
    isSuccess,
    error,
    reset: resetTunnel,
  } = useTunnel()

  // Load tokens from launches
  useEffect(() => {
    const loadTokens = async () => {
      try {
        setIsLoadingTokens(true)
        const allLaunches = await getAllLaunchRecords()
        const launchesWithChains = await Promise.all(
          allLaunches.map(launch => getLaunchWithChains(launch.somniaToken))
        )
        const validLaunches = launchesWithChains.filter((l): l is LaunchRecordWithChains => l !== null)
        setLaunches(validLaunches)
        
        // Set initial token if provided
        if (initialTokenAddress && !selectedToken) {
          setSelectedToken(initialTokenAddress)
        }
      } catch (err) {
        console.error('Error loading tokens:', err)
      } finally {
        setIsLoadingTokens(false)
      }
    }

    loadTokens()
  }, [initialTokenAddress, selectedToken])

  // Get current chain based on direction
  const currentChain = direction === 'somnia-to-base' ? somniaTestnet : baseSepolia
  const targetChain = direction === 'somnia-to-base' ? baseSepolia : somniaTestnet

  // Get token address for current chain
  const currentTokenAddress = selectedToken && launches.length > 0
    ? (() => {
        // Try to find launch by Somnia token address
        let launch = launches.find(l => l.somniaToken.toLowerCase() === selectedToken.toLowerCase())
        
        // If not found, try to find by Base token address (when switching to Base)
        if (!launch && direction === 'base-to-somnia') {
          launch = launches.find(l => 
            l.chainDeployments.some(d => {
              const normalized = d.chainId.toLowerCase().replace(/^0x0+/, '0x') || '0x0'
              const normalizedNoPrefix = normalized.replace('0x', '').toLowerCase()
              const decimalId = parseInt(normalizedNoPrefix || '0', 16)
              return (decimalId === 84532 || normalized === '0x14a34') && 
                     d.chainTokenAddress.toLowerCase() === selectedToken.toLowerCase()
            })
          )
        }
        
        if (!launch) return null
        
        if (direction === 'somnia-to-base') {
          return launch.somniaToken
    } else {
          // Find Base deployment
          const baseDeployment = launch.chainDeployments.find(d => {
            const normalized = d.chainId.toLowerCase().replace(/^0x0+/, '0x') || '0x0'
            const normalizedNoPrefix = normalized.replace('0x', '').toLowerCase()
            const decimalId = parseInt(normalizedNoPrefix || '0', 16)
            return decimalId === 84532 || normalized === '0x14a34'
          })
          return baseDeployment?.chainTokenAddress || null
        }
      })()
    : null

  // Read token balance
  const { data: tokenBalance } = useReadContract({
    address: currentTokenAddress as `0x${string}`,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: currentChain.id,
    query: { enabled: !!currentTokenAddress && !!address && isConnected },
  })

  // Read token allowance
  const spenderAddress = direction === 'somnia-to-base'
    ? getContractAddress(somniaTestnet.id, 'PUNCHPAD_FACTORY')
    : getContractAddress(baseSepolia.id, 'BASE_TUNNEL')

  const { data: tokenAllowance } = useReadContract({
    address: currentTokenAddress as `0x${string}`,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address && spenderAddress ? [address, spenderAddress] : undefined,
    chainId: currentChain.id,
    query: { enabled: !!currentTokenAddress && !!spenderAddress && !!address && isConnected },
  })

  // Get token info
  const selectedLaunch = launches.find(l => 
    direction === 'somnia-to-base' 
      ? l.somniaToken.toLowerCase() === selectedToken.toLowerCase()
      : l.chainDeployments.some(d => {
          const normalized = d.chainId.toLowerCase().replace(/^0x0+/, '0x') || '0x0'
          const normalizedNoPrefix = normalized.replace('0x', '').toLowerCase()
          const decimalId = parseInt(normalizedNoPrefix || '0', 16)
          return decimalId === 84532 && d.chainTokenAddress.toLowerCase() === selectedToken.toLowerCase()
        })
  )

  const handleApprove = async () => {
    if (!isConnected || !currentTokenAddress || !spenderAddress) return

    try {
      writeContract({
        address: currentTokenAddress as `0x${string}`,
        abi: erc20Abi,
        functionName: 'approve',
        args: [spenderAddress, parseEther(amount || '1000000')], // Approve large amount
        chainId: currentChain.id,
      })
    } catch (err: any) {
      alert(err.message || 'Approval failed')
    }
  }

  const handleTransfer = async () => {
    if (!isConnected) {
      alert('Please connect your wallet')
      return
    }

    if (chainId !== currentChain.id) {
      switchChain({ chainId: currentChain.id })
      return
    }

    if (!amount || parseFloat(amount) <= 0) {
      alert('Please enter an amount')
      return
    }

    if (!currentTokenAddress) {
      alert('Please select a token')
      return
    }

    // Check allowance
    const allowance = tokenAllowance as bigint || BigInt(0)
    const amountWei = parseEther(amount)
    if (allowance < amountWei) {
      alert('Please approve tokens first')
      return
    }

    try {
      if (direction === 'somnia-to-base') {
        await lockForTunnel(currentTokenAddress as `0x${string}`, amount)
      } else {
        // For Base → Somnia, we need the Base token address
        const baseDeployment = selectedLaunch?.chainDeployments.find(d => {
          const normalized = d.chainId.toLowerCase().replace(/^0x0+/, '0x') || '0x0'
          const normalizedNoPrefix = normalized.replace('0x', '').toLowerCase()
          const decimalId = parseInt(normalizedNoPrefix || '0', 16)
          return decimalId === 84532 || normalized === '0x14a34'
        })
        
        if (!baseDeployment?.chainTokenAddress) {
          alert('Token not deployed on Base')
          return
        }
        
        await burnTokens(baseDeployment.chainTokenAddress as `0x${string}`, amount)
      }
    } catch (err: any) {
      alert(err.message || 'Transaction failed')
    }
  }

  // Check if approval is needed
  // If allowance is undefined (still loading), assume approval is needed if amount > 0
  const needsApproval = amount && parseFloat(amount) > 0 && currentTokenAddress && spenderAddress
    ? tokenAllowance === undefined 
      ? true // Still loading, assume approval needed
      : (tokenAllowance as bigint) < parseEther(amount)
    : false

  const swapDirection = () => {
    setDirection(direction === 'somnia-to-base' ? 'base-to-somnia' : 'somnia-to-base')
    setAmount('')
    // Don't clear selectedToken - keep it so balance can be fetched
  }

  // Format number with commas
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

  // Available chains (only Base and Somnia enabled)
  const availableChains = [
    { id: somniaTestnet.id, name: 'Somnia', chainId: somniaTestnet.id.toString(), enabled: true },
    { id: baseSepolia.id, name: 'Base', chainId: baseSepolia.id.toString(), enabled: true },
  ]

  const handleChainSelect = (chainId: number) => {
    if (chainId === somniaTestnet.id) {
      setDirection('somnia-to-base')
    } else if (chainId === baseSepolia.id) {
      setDirection('base-to-somnia')
    }
    setShowChainSelector(false)
    setAmount('')
    setSelectedToken('')
  }

  // Reset state and refetch data after successful approval
  useEffect(() => {
    if (isApproveSuccess) {
      resetApprove()
      // Refetch allowance to update UI
      queryClient.invalidateQueries({
        queryKey: ['readContract', {
          address: currentTokenAddress,
          functionName: 'allowance',
          chainId: currentChain.id,
        }],
      })
    }
  }, [isApproveSuccess, resetApprove, queryClient, currentTokenAddress, currentChain.id])

  // Reset state and refetch data after successful transfer
  useEffect(() => {
    if (isSuccess && hash) {
      // Reset tunnel transaction state
      resetTunnel()
      
      // Clear amount
      setAmount('')
      
      // Refetch token balance to update UI
      if (currentTokenAddress) {
        queryClient.invalidateQueries({
          queryKey: ['readContract', {
            address: currentTokenAddress,
            functionName: 'balanceOf',
            chainId: currentChain.id,
          }],
        })
      }
    }
  }, [isSuccess, hash, resetTunnel, queryClient, currentTokenAddress, currentChain.id])

  return (
    <div className="max-w-md mx-auto">
      <div className="bg-black border border-gray-500/30 rounded-lg overflow-hidden">
        {/* From Section */}
        <div className="p-6 border-b border-gray-500/20">
          <div className="flex items-center justify-between mb-4">
            <label className="text-sm text-white/70">From</label>
            <div className="relative">
              <button
                onClick={() => setShowChainSelector(!showChainSelector)}
                className="flex items-center gap-2 px-3 py-1 text-xs text-white/70 hover:text-white border border-gray-500/30 rounded-lg hover:bg-gray-500/10 transition-colors"
              >
                <span>{currentChain.name}</span>
                <ChevronDown className={`w-3 h-3 transition-transform ${showChainSelector ? 'rotate-180' : ''}`} />
              </button>
              
              {showChainSelector && (
                <>
                  <div 
                    className="fixed inset-0 z-10" 
                    onClick={() => setShowChainSelector(false)}
                  />
                  <div className="absolute right-0 mt-2 bg-black border border-gray-500/30 rounded-lg overflow-hidden z-20 min-w-[140px]">
                    {availableChains.map((chain) => (
                  <button
                        key={chain.id}
                        onClick={() => chain.enabled && handleChainSelect(chain.id)}
                        disabled={!chain.enabled}
                        className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-500/10 transition-colors border-b border-gray-500/10 last:border-b-0 ${
                          currentChain.id === chain.id 
                            ? 'text-orange-500 bg-orange-500/10' 
                            : chain.enabled 
                            ? 'text-white' 
                            : 'text-white/30 cursor-not-allowed'
                    }`}
                  >
                        {chain.name}
                  </button>
                    ))}
                </div>
                </>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {/* Token Selector */}
            <div>
              <label className="block text-xs text-white/70 mb-2">Token</label>
              <div className="relative">
              <button
                onClick={() => setShowTokenSelector(!showTokenSelector)}
                  className="w-full flex items-center justify-between p-3 bg-gray-500/10 border border-gray-500/30 rounded-lg hover:bg-gray-500/20 transition-colors"
              >
                <div className="flex items-center gap-3">
                    {selectedLaunch ? (
                      <>
                        <div className="w-6 h-6 rounded-full bg-gray-500/20 flex items-center justify-center">
                          <span className="text-xs font-bold text-white">{selectedLaunch.symbol[0]}</span>
                        </div>
                        <span className="text-white font-semibold">{selectedLaunch.symbol}</span>
                      </>
                    ) : (
                      <span className="text-white/70">Select token</span>
                    )}
                  </div>
                  <ChevronDown className={`w-5 h-5 text-white/70 transition-transform ${showTokenSelector ? 'rotate-180' : ''}`} />
                </button>

                {showTokenSelector && (
                  <>
                    <div 
                      className="fixed inset-0 z-10" 
                      onClick={() => setShowTokenSelector(false)}
                    />
                    <div className="absolute z-20 mt-2 w-full bg-black border border-gray-500/30 rounded-lg overflow-hidden max-h-60 overflow-y-auto">
                      {isLoadingTokens ? (
                        <div className="p-4 text-center text-white/70 text-sm">Loading tokens...</div>
                      ) : launches.length === 0 ? (
                        <div className="p-4 text-center text-white/70 text-sm">No tokens available</div>
                      ) : (
                        launches
                          .filter(launch => {
                            if (direction === 'somnia-to-base') {
                              return true // All tokens available on Somnia
                            } else {
                              // Only show tokens deployed on Base
                              return launch.chainDeployments.some(d => {
                                const normalized = d.chainId.toLowerCase().replace(/^0x0+/, '0x') || '0x0'
                                const normalizedNoPrefix = normalized.replace('0x', '').toLowerCase()
                                const decimalId = parseInt(normalizedNoPrefix || '0', 16)
                                return decimalId === 84532 || normalized === '0x14a34'
                              })
                            }
                          })
                          .map((launch) => {
                            const tokenAddr = direction === 'somnia-to-base'
                              ? launch.somniaToken
                              : launch.chainDeployments.find(d => {
                                  const normalized = d.chainId.toLowerCase().replace(/^0x0+/, '0x') || '0x0'
                                  const normalizedNoPrefix = normalized.replace('0x', '').toLowerCase()
                                  const decimalId = parseInt(normalizedNoPrefix || '0', 16)
                                  return decimalId === 84532 || normalized === '0x14a34'
                                })?.chainTokenAddress || ''
                            
                            return (
                              <button
                                key={launch.somniaToken}
                                onClick={() => {
                                  setSelectedToken(tokenAddr)
                                  setShowTokenSelector(false)
                                }}
                                className="w-full px-4 py-3 text-left hover:bg-gray-500/10 transition-colors border-b border-gray-500/10 last:border-b-0"
                              >
                                <div className="text-white font-semibold">{launch.name}</div>
                                <div className="text-white/70 text-xs">{launch.symbol}</div>
                              </button>
                            )
                          })
                      )}
                    </div>
                  </>
                )}
                </div>
            </div>

            {/* Balance Display */}
            {isConnected && tokenBalance !== undefined && (
              <div className="text-xs text-white/70">
                Balance: <span className="text-white font-semibold">{formatNumber(tokenBalance as bigint)}</span>
              </div>
            )}

            {/* Amount Input */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="block text-xs text-white/70">Amount</label>
                {tokenBalance && (
                  <button
                    onClick={() => setAmount(formatEther(tokenBalance as bigint))}
                    className="text-xs text-white/70 hover:text-white"
                  >
                    Max
                  </button>
                )}
              </div>
              <input
                type="number"
                value={amount}
                onChange={(e) => {
                  const value = e.target.value
                  if (tokenBalance && parseFloat(value) > parseFloat(formatEther(tokenBalance as bigint))) {
                    return
                  }
                  setAmount(value)
                }}
                max={tokenBalance ? formatEther(tokenBalance as bigint) : undefined}
                className="w-full px-4 py-3 bg-gray-500/10 border border-gray-500/30 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 transition-colors"
                placeholder="0.0"
                step="0.000001"
              />
              {tokenBalance && parseFloat(amount) > parseFloat(formatEther(tokenBalance as bigint)) && (
                <p className="text-xs text-red-500 mt-1">Amount exceeds balance</p>
              )}
            </div>
          </div>
        </div>

        {/* Swap Direction Button */}
        <div className="flex justify-center -my-4 relative z-10">
          <button
            onClick={swapDirection}
            className="w-10 h-10 rounded-full bg-black border-2 border-gray-500/30 hover:border-orange-500 flex items-center justify-center transition-colors group"
            aria-label="Swap direction"
          >
            <ArrowUpDown className="w-5 h-5 text-white/70 group-hover:text-orange-500 transition-colors" />
          </button>
        </div>

        {/* To Section */}
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <label className="text-sm text-white/70">To</label>
            <span className="text-xs text-white/70">{targetChain.name}</span>
          </div>

          <div className="p-3 bg-gray-500/10 border border-gray-500/30 rounded-lg">
            <div className="text-sm text-white/70">You will receive</div>
            <div className="text-xl font-semibold text-white mt-1">
              {amount || '0.0'} <span className="text-white/70 text-sm">{selectedLaunch?.symbol || 'tokens'}</span>
            </div>
          </div>
        </div>

        {/* Error/Success Messages */}
        {(error || approveError) && (
          <div className="px-6 pb-4">
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3">
              <p className="text-red-500 text-sm">
                Error: {(error || approveError)?.message || 'Transaction failed'}
              </p>
            </div>
          </div>
        )}

        {(isSuccess || isApproveSuccess) && (hash || approveHash) && (
          <div className="px-6 pb-4">
            <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3">
              <p className="text-green-500 text-sm mb-1">
                {isApproveSuccess ? 'Approval successful!' : 'Transaction submitted successfully!'}
              </p>
              <p className="text-green-500/70 text-xs">
                {(hash || approveHash)?.slice(0, 10)}...{(hash || approveHash)?.slice(-8)}
              </p>
            </div>
          </div>
        )}

        {/* Transfer Button */}
        <div className="px-6 pb-6">
          {chainId !== currentChain.id && (
            <div className="mb-4 bg-orange-500/10 border border-orange-500/30 rounded-lg p-3">
              <p className="text-orange-500 text-sm text-center">
                Please switch to {currentChain.name} to proceed
              </p>
            </div>
          )}

          <button
            onClick={needsApproval ? handleApprove : handleTransfer}
            disabled={
              !isConnected || 
              (needsApproval ? (isApprovePending || isApproveConfirming) : (isPending || isConfirming)) ||
              chainId !== currentChain.id || 
              !amount || 
              !selectedToken ||
              parseFloat(amount) <= 0 ||
              (tokenBalance && parseFloat(amount) > parseFloat(formatEther(tokenBalance as bigint)))
            }
            className="w-full py-3 px-4 bg-orange-500 text-black font-semibold rounded-lg hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {!isConnected
              ? 'Connect Wallet'
              : chainId !== currentChain.id
              ? `Switch to ${currentChain.name}`
              : needsApproval
              ? (isApprovePending || isApproveConfirming ? 'Approving...' : 'Approve')
              : (isPending || isConfirming
              ? 'Processing...'
              : `Transfer to ${targetChain.name}`)}
          </button>
        </div>
      </div>
    </div>
  )
}
