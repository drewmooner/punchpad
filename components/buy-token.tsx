'use client'

import { useState, useEffect } from 'react'
import { useAccount, useChainId, useSwitchChain, useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { useQueryClient } from '@tanstack/react-query'
import { somniaTestnet } from '@/lib/chains'
import { getContractAddress } from '@/lib/contracts/addresses'
import { PUNCHPAD_FACTORY_ABI, WSOMI_ABI } from '@/lib/contracts/abis'
import { parseEther, formatEther, erc20Abi } from 'viem'

interface BuyTokenProps {
  tokenAddress: string
  tokenName?: string
  tokenSymbol?: string
  onFaucetClick?: () => void
}

const VIRTUAL_TOKEN_RESERVE = parseEther('1000000') // 1,000,000 tokens

export function BuyToken({ tokenAddress, tokenName, tokenSymbol, onFaucetClick }: BuyTokenProps) {
  const { address, isConnected } = useAccount()
  const chainId = useChainId()
  const { switchChain } = useSwitchChain()
  const queryClient = useQueryClient()
  const { writeContract, data: hash, isPending, error, reset } = useWriteContract()
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash })

  const [wsomiAmount, setWsomiAmount] = useState('')
  const [tokenAmount, setTokenAmount] = useState('')
  const [estimatedTokens, setEstimatedTokens] = useState<bigint>(BigInt(0))
  const [estimatedWSOMI, setEstimatedWSOMI] = useState<bigint>(BigInt(0))
  const [inputMode, setInputMode] = useState<'wsomi' | 'tokens'>('wsomi')
  const [txType, setTxType] = useState<'approve' | 'buy' | null>(null)

  const factoryAddress = getContractAddress(somniaTestnet.id, 'PUNCHPAD_FACTORY')
  const wsomiAddress = getContractAddress(somniaTestnet.id, 'WSOMI')

  // Read token info from contract
  const { data: tokenInfo } = useReadContract({
    address: factoryAddress,
    abi: PUNCHPAD_FACTORY_ABI,
    functionName: 'tokenInfo',
    args: [tokenAddress as `0x${string}`],
    chainId: somniaTestnet.id,
    query: { enabled: !!factoryAddress && !!tokenAddress },
  })

  // Read WSOMI balance
  const { data: wsomiBalance } = useReadContract({
    address: wsomiAddress,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: somniaTestnet.id,
    query: { enabled: !!wsomiAddress && !!address && isConnected },
  })

  // Read WSOMI allowance
  const { data: wsomiAllowance } = useReadContract({
    address: wsomiAddress,
    abi: erc20Abi,
    functionName: 'allowance',
    args: address && factoryAddress ? [address, factoryAddress] : undefined,
    chainId: somniaTestnet.id,
    query: { enabled: !!wsomiAddress && !!factoryAddress && !!address && isConnected },
  })

  // Use contract's getTokensOut function to calculate tokens
  const { data: tokensOut } = useReadContract({
    address: factoryAddress,
    abi: PUNCHPAD_FACTORY_ABI,
    functionName: 'getTokensOut',
    args: tokenInfo && wsomiAmount && parseFloat(wsomiAmount) > 0
      ? [parseEther(wsomiAmount), tokenInfo[3] as bigint, tokenInfo[4] as bigint]
      : undefined,
    chainId: somniaTestnet.id,
    query: { enabled: !!factoryAddress && !!tokenInfo && !!wsomiAmount && parseFloat(wsomiAmount) > 0 },
  })

  // Use contract's getWSOMIOut function to calculate WSOMI needed
  const { data: wsomiOut } = useReadContract({
    address: factoryAddress,
    abi: PUNCHPAD_FACTORY_ABI,
    functionName: 'getWSOMIOut',
    args: tokenInfo && tokenAmount && parseFloat(tokenAmount) > 0
      ? [parseEther(tokenAmount), tokenInfo[3] as bigint, tokenInfo[4] as bigint]
      : undefined,
    chainId: somniaTestnet.id,
    query: { enabled: !!factoryAddress && !!tokenInfo && !!tokenAmount && parseFloat(tokenAmount) > 0 },
  })

  // Update estimated tokens when WSOMI amount changes
  useEffect(() => {
    if (tokensOut) {
      setEstimatedTokens(tokensOut as bigint)
    } else {
      setEstimatedTokens(BigInt(0))
    }
  }, [tokensOut])

  // Update estimated WSOMI when token amount changes
  useEffect(() => {
    if (wsomiOut) {
      setEstimatedWSOMI(wsomiOut as bigint)
    } else {
      setEstimatedWSOMI(BigInt(0))
    }
  }, [wsomiOut])

  // Sync inputs when switching modes (only when mode changes, not on every input change)
  useEffect(() => {
    if (inputMode === 'tokens' && tokenAmount && estimatedWSOMI > BigInt(0)) {
      const wsomiValue = formatEther(estimatedWSOMI)
      if (wsomiValue !== wsomiAmount) {
        setWsomiAmount(wsomiValue)
      }
    } else if (inputMode === 'wsomi' && wsomiAmount && estimatedTokens > BigInt(0)) {
      const tokenValue = formatEther(estimatedTokens)
      if (tokenValue !== tokenAmount) {
        setTokenAmount(tokenValue)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputMode, estimatedTokens, estimatedWSOMI])

  // Reset state and refetch data after success
  useEffect(() => {
    if (isSuccess) {
      // Reset transaction state
      reset()
      setTxType(null)
      
      // Clear input amounts
      setWsomiAmount('')
      setTokenAmount('')
      
      // Refetch allowance and balance to update UI
      queryClient.invalidateQueries({
        queryKey: ['readContract', {
          address: wsomiAddress,
          functionName: 'allowance',
          chainId: somniaTestnet.id,
        }],
      })
      queryClient.invalidateQueries({
        queryKey: ['readContract', {
          address: wsomiAddress,
          functionName: 'balanceOf',
          chainId: somniaTestnet.id,
        }],
      })
      queryClient.invalidateQueries({
        queryKey: ['readContract', {
          address: factoryAddress,
          functionName: 'tokenInfo',
          chainId: somniaTestnet.id,
        }],
      })
    }
  }, [isSuccess, reset, queryClient, wsomiAddress, factoryAddress])

  const handleBuy = async () => {
    if (!isConnected) {
      alert('Please connect your wallet')
      return
    }

    if (chainId !== somniaTestnet.id) {
      switchChain({ chainId: somniaTestnet.id })
      return
    }

    const finalWsomiAmount = inputMode === 'wsomi' ? wsomiAmount : (estimatedWSOMI > BigInt(0) ? formatEther(estimatedWSOMI) : '')

    if (!finalWsomiAmount || parseFloat(finalWsomiAmount) <= 0) {
      alert('Please enter amount')
      return
    }

    if (!factoryAddress) {
      alert('Factory address not configured')
      return
    }

    const wsomiIn = parseEther(finalWsomiAmount)
    const allowance = wsomiAllowance as bigint || BigInt(0)

    // Check if approval is needed
    if (allowance < wsomiIn) {
      // Don't alert - the approve button should be visible instead
      // Just return early to prevent the buy
      return
    }

    setTxType('buy')
    try {
      writeContract({
        address: factoryAddress,
        abi: PUNCHPAD_FACTORY_ABI,
        functionName: 'buy',
        args: [tokenAddress as `0x${string}`, wsomiIn],
        chainId: somniaTestnet.id,
      })
    } catch (err: any) {
      setTxType(null)
      alert(err.message || 'Buy failed')
    }
  }

  const handleApprove = async () => {
    if (!isConnected || !wsomiAddress || !factoryAddress) return

    // Always approve 1 million WSOMI instead of exact amount
    const approvalAmount = parseEther('1000000') // 1 million WSOMI

    setTxType('approve')
    try {
      writeContract({
        address: wsomiAddress,
        abi: WSOMI_ABI,
        functionName: 'approve',
        args: [factoryAddress, approvalAmount],
        chainId: somniaTestnet.id,
      })
    } catch (err: any) {
      setTxType(null)
      alert(err.message || 'Approval failed')
    }
  }

  if (!tokenInfo) {
    return (
      <div className="text-center py-4">
        <p className="text-white/70 text-sm">Loading bonding curve data...</p>
      </div>
    )
  }

  const [exists, migrated, tokensSold, virtualWSOMI, virtualTokens, pair] = tokenInfo as [boolean, boolean, bigint, bigint, bigint, `0x${string}`]

  if (!exists || migrated) {
    return (
      <div className="bg-gray-500/10 border border-gray-500/30 rounded-lg p-4">
        <p className="text-white/70 text-sm">Bonding phase completed. Token is now on DEX.</p>
        {pair !== '0x0000000000000000000000000000000000000000' && (
          <a
            href={`https://shannon-explorer.somnia.network/address/${pair}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-white/70 hover:text-white text-sm underline mt-2 inline-block"
          >
            View DEX Pair →
          </a>
        )}
      </div>
    )
  }

  // Format numbers with commas and reasonable decimals
  const formatNumber = (value: bigint | string, decimals: number = 2): string => {
    const num = typeof value === 'string' ? parseFloat(value) : parseFloat(formatEther(value))
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: decimals,
    }).format(num)
  }

  const tokensSoldFormatted = formatNumber(tokensSold, 0)
  const virtualTokensFormatted = formatNumber(virtualTokens, 0)
  const totalTokens = formatNumber(VIRTUAL_TOKEN_RESERVE, 0)
  const progressPercent = (Number(tokensSold) / Number(VIRTUAL_TOKEN_RESERVE)) * 100

  const currentAmount = inputMode === 'wsomi' ? wsomiAmount : (estimatedWSOMI > BigInt(0) ? formatEther(estimatedWSOMI) : '')
  // Check if approval is needed - if allowance is undefined (still loading), assume approval needed if amount > 0
  const needsApproval = currentAmount && parseFloat(currentAmount) > 0 && factoryAddress
    ? wsomiAllowance === undefined 
      ? true // Still loading, assume approval needed
      : (wsomiAllowance as bigint) < parseEther(currentAmount)
    : false

  return (
    <div className="space-y-4">
      {/* Token Name & Image */}
      {tokenName && tokenSymbol && (
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-full bg-gray-500/20 flex items-center justify-center border border-gray-500/30">
            <span className="text-xl font-bold text-white" style={{ fontFamily: 'Comic Sans MS, cursive' }}>
              {tokenSymbol[0]}
            </span>
          </div>
          <div>
            <h3 className="text-white font-semibold text-lg" style={{ fontFamily: 'Comic Sans MS, cursive' }}>
              {tokenName}
            </h3>
            <p className="text-white/70 text-xs">{tokenSymbol}</p>
          </div>
        </div>
      )}

      {/* WSOMI Balance */}
      {isConnected && wsomiBalance !== undefined && (
        <div className="text-xs text-white/70">
          Balance: <span className="text-white font-semibold">{formatEther(wsomiBalance as bigint)} WSOMI</span>
        </div>
      )}

      {/* Buy Input */}
      <div>
        <label className="block text-xs text-white/70 mb-1.5">
          {inputMode === 'wsomi' ? 'WSOMI Amount' : 'Token Amount'}
        </label>
        {inputMode === 'wsomi' ? (
          <>
            <div className="relative">
              <input
                type="text"
                inputMode="decimal"
                value={wsomiAmount}
                onChange={(e) => {
                  const value = e.target.value
                  // Only allow numbers and decimal point
                  if (value === '' || /^\d*\.?\d*$/.test(value)) {
                    // Restrict input to balance if connected
                    if (wsomiBalance && parseFloat(value) > parseFloat(formatEther(wsomiBalance as bigint))) {
                      return
                    }
                    setWsomiAmount(value)
                  }
                }}
                className="w-full pl-3 pr-10 py-1.5 bg-gray-500/10 border border-gray-500/30 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 text-sm"
                placeholder="0.0"
              />
              <button
                onClick={() => {
                  setInputMode('tokens')
                  setWsomiAmount('')
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-white/70 hover:text-white transition-colors p-1"
                title="Switch to Token Amount"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"/>
                </svg>
              </button>
            </div>
            {wsomiBalance && (
              <button
                onClick={() => setWsomiAmount(formatEther(wsomiBalance as bigint))}
                className="mt-2 px-3 py-1 text-xs text-white/70 hover:text-white border border-gray-500/30 rounded-lg hover:bg-gray-500/10 transition-colors"
              >
                Max
              </button>
            )}
            {wsomiAmount && parseFloat(wsomiAmount) > 0 && wsomiBalance && parseFloat(wsomiAmount) > parseFloat(formatEther(wsomiBalance as bigint)) && (
              <div className="mt-2 p-2 bg-red-500/10 border border-red-500/30 rounded-lg">
                <p className="text-xs text-red-500 mb-1">
                  Insufficient WSOMI balance
                </p>
                {onFaucetClick ? (
                  <p className="text-xs text-white/70">
                    Need more WSOMI?{' '}
                    <button
                      onClick={onFaucetClick}
                      className="text-orange-500 font-semibold hover:text-orange-400 underline"
                    >
                      Use the Faucet
                    </button>
                    {' '}to get test tokens.
                  </p>
                ) : (
                  <p className="text-xs text-white/70">
                    Need more WSOMI? Use the <span className="text-orange-500 font-semibold">Faucet</span> button to get test tokens.
                  </p>
                )}
              </div>
            )}
            {estimatedTokens > BigInt(0) && (
              <div className="mt-2 p-2 bg-gray-500/10 border border-gray-500/30 rounded-lg">
                <p className="text-xs text-white/70">You will receive</p>
                <p className="text-sm text-white font-semibold">{formatNumber(estimatedTokens, 6)} {tokenSymbol || 'tokens'}</p>
                <p className="text-xs text-white/50 mt-1">Exact amount: {formatEther(estimatedTokens)} {tokenSymbol || 'tokens'}</p>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="relative">
              <input
                type="text"
                inputMode="decimal"
                value={tokenAmount}
                onChange={(e) => {
                  const value = e.target.value
                  // Only allow numbers and decimal point
                  if (value === '' || /^\d*\.?\d*$/.test(value)) {
                    setTokenAmount(value)
                  }
                }}
                className="w-full pl-3 pr-10 py-1.5 bg-gray-500/10 border border-gray-500/30 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 text-sm"
                placeholder="0.0"
              />
              <button
                onClick={() => {
                  setInputMode('wsomi')
                  setTokenAmount('')
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-white/70 hover:text-white transition-colors p-1"
                title="Switch to WSOMI Amount"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"/>
                </svg>
              </button>
            </div>
            {estimatedWSOMI > BigInt(0) && (
              <div className="mt-2 p-2 bg-gray-500/10 border border-gray-500/30 rounded-lg">
                <p className="text-xs text-white/70">You will pay</p>
                <p className="text-sm text-white font-semibold">{formatNumber(estimatedWSOMI, 6)} WSOMI</p>
                <p className="text-xs text-white/50 mt-1">Exact amount: {formatEther(estimatedWSOMI)} WSOMI</p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Buy/Approve Button */}
      <button
        onClick={needsApproval ? handleApprove : handleBuy}
        disabled={
          !isConnected || 
          (needsApproval ? (isPending || isConfirming) : (isPending || isConfirming)) ||
          chainId !== somniaTestnet.id || 
          (inputMode === 'wsomi' && !wsomiAmount) ||
          (inputMode === 'tokens' && !tokenAmount) ||
          (inputMode === 'wsomi' && wsomiBalance && parseFloat(wsomiAmount) > parseFloat(formatEther(wsomiBalance as bigint)))
        }
        className="w-full py-2 px-4 bg-orange-500 text-black font-semibold rounded-lg hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm"
      >
        {!isConnected
          ? 'Connect Wallet'
          : chainId !== somniaTestnet.id
          ? 'Switch to Somnia Testnet'
          : needsApproval
          ? (isPending || isConfirming ? 'Approving...' : 'Approve WSOMI')
          : (isPending || isConfirming
          ? 'Buying...'
          : 'Buy Tokens')}
      </button>

      {/* Error/Success Messages */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3">
          <p className="text-red-500 text-sm">
            Error: {error.message || 'Transaction failed'}
          </p>
        </div>
      )}

      {isSuccess && hash && (
        <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3">
          <p className="text-green-500 text-sm mb-1">
            {txType === 'approve' ? 'Approval successful!' : 'Purchase successful!'}
          </p>
          <p className="text-green-500/70 text-xs">
            {hash.slice(0, 10)}...{hash.slice(-8)}
          </p>
        </div>
      )}
    </div>
  )
}
