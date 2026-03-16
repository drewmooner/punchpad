'use client'

import { useState, useRef, useEffect } from 'react'
import { useAccount, useChainId, useSwitchChain, useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { somniaTestnet } from '@/lib/chains'
import { getContractAddress } from '@/lib/contracts/addresses'
import { PUNCHPAD_FACTORY_ABI } from '@/lib/contracts/abis'
import { parseEther, formatEther, erc20Abi } from 'viem'
import Image from 'next/image'
import { ChevronDown, ArrowUpDown } from 'lucide-react'

interface SwapComponentProps {
  tokenAddress?: string
}

export function SwapComponent({ tokenAddress }: SwapComponentProps) {
  const { address, isConnected } = useAccount()
  const chainId = useChainId()
  const { switchChain } = useSwitchChain()
  const { writeContract, data: hash, isPending, error } = useWriteContract()
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash })

  // If tokenAddress is provided, default to buying (WSOMI -> token)
  // Otherwise, default to selling (token -> WSOMI)
  const [fromToken, setFromToken] = useState(tokenAddress ? 'WSOMI' : (tokenAddress || ''))
  const [toToken, setToToken] = useState(tokenAddress ? tokenAddress : 'WSOMI')
  const [amount, setAmount] = useState('')
  const [estimatedOutput, setEstimatedOutput] = useState('0')
  const [showTokenSelector, setShowTokenSelector] = useState(false)

  // Get token balance
  const { data: tokenBalance } = useReadContract({
    address: fromToken as `0x${string}`,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: somniaTestnet.id,
    query: { enabled: !!fromToken && !!address && isConnected },
  })

  // Get WSOMI balance
  const wsomiAddress = getContractAddress(somniaTestnet.id, 'WSOMI')
  const { data: wsomiBalance } = useReadContract({
    address: wsomiAddress,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId: somniaTestnet.id,
    query: { enabled: !!wsomiAddress && !!address && isConnected },
  })

  // Get router address
  const routerAddress = getContractAddress(somniaTestnet.id, 'V2_ROUTER')

  // Update estimated output when amount changes
  useEffect(() => {
    if (amount && parseFloat(amount) > 0) {
      // Placeholder calculation - would need actual DEX router call for real estimate
      // For now, just show a placeholder value
      setEstimatedOutput(amount) // This is a placeholder - replace with actual DEX calculation
    } else {
      setEstimatedOutput('0')
    }
  }, [amount, fromToken, toToken])

  const handleSwap = async () => {
    if (!isConnected) {
      alert('Please connect your wallet')
      return
    }

    if (!amount || !fromToken) {
      alert('Please enter amount and select token')
      return
    }

    if (chainId !== somniaTestnet.id) {
      switchChain({ chainId: somniaTestnet.id })
      return
    }

    if (!routerAddress) {
      alert('Router address not configured')
      return
    }

    try {
      // For now, this is a placeholder - DEX swap implementation
      // Would need to call UniswapV2Router02.swapExactTokensForTokens or similar
      alert('DEX swap functionality coming soon')
    } catch (err: any) {
      alert(err.message || 'Swap failed')
    }
  }

  const currentBalance = fromToken === 'WSOMI' 
    ? wsomiBalance 
    : tokenBalance

  return (
    <div className="max-w-md mx-auto">
      <div className="bg-black/80 backdrop-blur-sm rounded-2xl border border-gray-500/30 overflow-hidden">
        {/* From Section */}
        <div className="p-6 border-b border-gray-500/20">
          <div className="flex items-center justify-between mb-4">
            <label className="block text-xs text-gray-400">From</label>
          </div>

          <div className="space-y-3">
            {/* Token Selector */}
            <div>
              <label className="block text-xs text-gray-400 mb-2">Token</label>
              <button
                onClick={() => setShowTokenSelector(!showTokenSelector)}
                className="w-full flex items-center justify-between p-3 bg-gray-500/10 border border-gray-500/30 rounded-lg hover:bg-gray-500/20 transition-colors group"
              >
                <div className="flex items-center gap-3">
                  {fromToken === 'WSOMI' ? (
                    <>
                      <div className="w-6 h-6 rounded-full bg-orange-500/20 flex items-center justify-center">
                        <span className="text-xs font-bold text-orange-500">W</span>
                      </div>
                      <span className="text-white font-semibold">WSOMI</span>
                    </>
                  ) : fromToken ? (
                    <>
                      <Image
                        src="/logo.png"
                        alt="Token"
                        width={24}
                        height={24}
                        className="object-contain"
                      />
                      <span className="text-white font-semibold">{fromToken.slice(0, 6)}...{fromToken.slice(-4)}</span>
                    </>
                  ) : (
                    <span className="text-gray-400">Select token</span>
                  )}
                </div>
                <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform ${showTokenSelector ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {/* Amount Input */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="block text-xs text-gray-400">Amount</label>
                {currentBalance && (
                  <button
                    onClick={() => setAmount(formatEther(currentBalance))}
                    className="text-xs text-orange-500 hover:text-orange-400"
                  >
                    Max: {formatEther(currentBalance)}
                  </button>
                )}
              </div>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-4 py-3 bg-gray-500/10 border border-gray-500/30 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 focus:text-orange-500 transition-colors"
                placeholder="0.0"
                step="0.000001"
              />
            </div>
          </div>
        </div>

        {/* Swap Direction Button */}
        <div className="flex justify-center -my-4 relative z-10">
          <button
            onClick={() => {
              const temp = fromToken
              setFromToken(toToken)
              setToToken(temp)
              setAmount('')
            }}
            className="w-10 h-10 rounded-full bg-black border-2 border-gray-500/30 hover:border-orange-500 flex items-center justify-center transition-colors group"
            aria-label="Swap direction"
          >
            <ArrowUpDown className="w-5 h-5 text-gray-400 group-hover:text-orange-500 transition-colors" />
          </button>
        </div>

        {/* To Section */}
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <label className="block text-xs text-gray-400">To</label>
          </div>

          <div className="p-3 bg-gray-500/10 border border-gray-500/30 rounded-lg">
              <div className="text-sm text-gray-400">You will receive</div>
            <div className="text-xl font-semibold text-white mt-1">
              {estimatedOutput || '0.0'} <span className="text-gray-400 text-sm">{toToken}</span>
            </div>
            {amount && estimatedOutput && estimatedOutput !== '0' && parseFloat(estimatedOutput) > 0 && (
              <div className="text-xs text-gray-500 mt-1">
                ≈ {((parseFloat(estimatedOutput) / parseFloat(amount)) * 100).toFixed(2)}% rate
              </div>
            )}
          </div>
        </div>

        {/* Error/Success Messages */}
        {error && (
          <div className="px-6 pb-4">
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3">
              <p className="text-red-500 text-sm">
                Error: {error.message || 'Transaction failed'}
              </p>
            </div>
          </div>
        )}

        {isSuccess && hash && (
          <div className="px-6 pb-4">
            <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3">
              <p className="text-green-500 text-sm mb-1">
                Swap successful!
              </p>
              <p className="text-green-500/70 text-xs">
                {hash.slice(0, 10)}...{hash.slice(-8)}
              </p>
            </div>
          </div>
        )}

        {/* Swap Button */}
        <div className="px-6 pb-6">
          {chainId !== somniaTestnet.id && (
            <div className="mb-4 bg-orange-500/10 border border-orange-500/30 rounded-lg p-3">
              <p className="text-orange-500 text-sm text-center">
                Please switch to Somnia Testnet to proceed
              </p>
            </div>
          )}

          <button
            onClick={handleSwap}
            disabled={!isConnected || isPending || isConfirming || chainId !== somniaTestnet.id || !amount || !fromToken}
            className="w-full py-3 px-4 bg-orange-500 text-black font-semibold rounded-lg hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {!isConnected
              ? 'Connect Wallet'
              : chainId !== somniaTestnet.id
              ? `Switch to Somnia Testnet`
              : isPending || isConfirming
              ? 'Swapping...'
              : 'Swap'}
          </button>
        </div>
      </div>
    </div>
  )
}
