'use client'

import { useState, useEffect } from 'react'
import { useAccount, useWriteContract, useWaitForTransactionReceipt, useReadContract, useBalance } from 'wagmi'
import { Navbar } from '@/components/navbar'
import { somniaTestnet } from '@/lib/chains'
import { useLaunch, chainIdToAddress } from '@/lib/hooks/use-launch'
import { parseEther, formatEther } from 'viem'
import { WSOMI_ABI } from '@/lib/contracts/abis'
import { getContractAddress } from '@/lib/contracts/addresses'
import { X, Droplets } from 'lucide-react'

export default function LaunchPage() {
  const { address, isConnected, chain } = useAccount()
  const [formData, setFormData] = useState({
    name: '',
    symbol: '',
    totalSupply: '',
    liquidityAmount: '',
    deployerAllocationPercent: '10', // Default to 10%
    destinationChains: ['base'] as string[], // Selected chains
  })
  const [step, setStep] = useState<'form' | 'approving' | 'launching' | 'success'>('form')
  const [needsApprovalStep, setNeedsApprovalStep] = useState(false)
  const [showWrapModal, setShowWrapModal] = useState(false)
  const [wrapAmount, setWrapAmount] = useState('')
  const [unwrapAmount, setUnwrapAmount] = useState('')
  const [wrapMode, setWrapMode] = useState<'wrap' | 'unwrap'>('wrap')

  const {
    approveWSOMI,
    launchToken,
    needsApproval,
    hasEnoughBalance,
    allowance,
    balance,
    nativeBalance,
    hash,
    isPending,
    isConfirming,
    isSuccess,
    error,
  } = useLaunch()

  useEffect(() => {
    if (isSuccess && step === 'launching') {
      setStep('success')
    }
  }, [isSuccess, step])

  useEffect(() => {
    if (isSuccess && step === 'approving' && needsApprovalStep) {
      // Approval succeeded, now launch automatically
      setNeedsApprovalStep(false)
      setStep('launching')
      const destinationChains: `0x${string}`[] = []
      if (formData.destinationChains.includes('base')) {
        // Convert chain ID to address format (pad to 20 bytes)
        const chainId = '0x14A34' as `0x${string}` // Base Sepolia (84532)
        destinationChains.push(chainIdToAddress(chainId))
      }
      // Remove commas from totalSupply before passing to launchToken
      const totalSupplyValue = formData.totalSupply.replace(/,/g, '')
      
      launchToken(
        formData.name,
        formData.symbol,
        totalSupplyValue,
        formData.liquidityAmount,
        formData.deployerAllocationPercent,
        destinationChains
      ).catch((err: any) => {
        alert(err.message || 'Launch failed')
        setStep('form')
      })
    }
  }, [isSuccess, step, needsApprovalStep, formData, launchToken])

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isConnected || chain?.id !== somniaTestnet.id) {
      alert('Please connect your wallet and switch to Somnia Testnet')
      return
    }

    // Validate total supply minimum
    const totalSupplyNum = parseFloat(formData.totalSupply.replace(/,/g, '')) || 0
    if (totalSupplyNum < 10000000) {
      alert('Total supply must be at least 10,000,000')
      return
    }

    const balanceCheck = hasEnoughBalance(formData.liquidityAmount)
    if (!balanceCheck.hasEnough) {
      if (balanceCheck.missingWSOMI) {
        alert(`Insufficient WSOMI balance. You need ${formData.liquidityAmount} WSOMI for initial liquidity, but you only have ${balance} WSOMI. Missing: ${balanceCheck.missingWSOMI} WSOMI`)
      } else if (balanceCheck.missingSTT) {
        alert(`Insufficient STT balance. You need 1 STT for the launch fee, but you only have ${nativeBalance} STT.`)
      } else {
        alert(`Insufficient balance. You need ${formData.liquidityAmount} WSOMI for initial liquidity and 1 STT for the launch fee.`)
      }
      return
    }

    try {
      // If approval is needed, do that first
      if (needsApproval(formData.liquidityAmount) && formData.liquidityAmount) {
        setStep('approving')
        setNeedsApprovalStep(true)
        const liquidityWei = parseEther(formData.liquidityAmount)
        await approveWSOMI(liquidityWei)
        // Launch will happen automatically after approval confirms (see useEffect)
        return
      }

      setStep('launching')
      // Convert selected chains to chain IDs (as addresses)
      const destinationChains: `0x${string}`[] = []
      if (formData.destinationChains.includes('base')) {
        // Convert chain ID to address format (pad to 20 bytes)
        const chainId = '0x14A34' as `0x${string}` // Base Sepolia (84532)
        destinationChains.push(chainIdToAddress(chainId))
      }

      // Remove commas from totalSupply before passing to launchToken
      const totalSupplyValue = formData.totalSupply.replace(/,/g, '')
      
      await launchToken(
        formData.name,
        formData.symbol,
        totalSupplyValue,
        formData.liquidityAmount,
        formData.deployerAllocationPercent,
        destinationChains
      )
    } catch (err: any) {
      alert(err.message || 'Transaction failed')
      setStep('form')
      setNeedsApprovalStep(false)
    }
  }

  return (
    <div className="min-h-screen relative">
      <div className="fixed top-0 right-0 w-96 h-96 bg-gradient-to-br from-orange-500/20 via-orange-400/10 to-transparent rounded-full blur-3xl pointer-events-none" />
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative z-10">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="text-lg text-gray-400 mb-2">
            <span className="text-orange-500" style={{ fontFamily: 'Comic Sans MS, cursive' }}>Launch</span> Your Token
          </h1>
          <button
            onClick={() => setShowWrapModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-black/80 backdrop-blur-sm border border-gray-500/30 rounded-lg text-white hover:bg-gray-500/10 hover:border-orange-500 transition-colors"
          >
            <Droplets className="w-4 h-4 text-orange-500" />
            <span className="font-semibold">Faucet</span>
          </button>
        </div>

        {!isConnected ? (
          <div className="bg-black/80 backdrop-blur-sm border border-gray-500/30 rounded-lg p-8 text-center">
            <p className="text-gray-400 mb-4">
              Please connect your wallet to launch a token
            </p>
          </div>
        ) : chain?.id !== somniaTestnet.id ? (
          <div className="bg-orange-500/10 border border-gray-500/30 rounded-lg p-8 text-center">
            <p className="text-orange-500">
              Please switch to Somnia Testnet to launch tokens
            </p>
          </div>
        ) : (
          <form onSubmit={handleLaunch} className="space-y-6">
            <div className="bg-black/80 backdrop-blur-sm border border-gray-500/30 rounded-lg p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-white mb-2">
                    Token Name
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-500/30 rounded-lg bg-black/50 text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 transition-colors"
                    placeholder="My Awesome Token"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-white mb-2">
                    Token Symbol
                  </label>
                  <input
                    type="text"
                    value={formData.symbol}
                    onChange={(e) => setFormData({ ...formData, symbol: e.target.value.toUpperCase() })}
                    className="w-full px-4 py-2 border border-gray-500/30 rounded-lg bg-black/50 text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 transition-colors"
                    placeholder="MAT"
                    maxLength={10}
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-white mb-2">
                    Total Supply (minimum 10,000,000)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formData.totalSupply ? new Intl.NumberFormat('en-US').format(parseFloat(formData.totalSupply.replace(/,/g, '')) || 0) : ''}
                    onChange={(e) => {
                      // Remove commas and non-numeric characters
                      const val = e.target.value.replace(/,/g, '').replace(/[^0-9.]/g, '')
                      // Only allow numbers
                      if (val === '' || /^\d*\.?\d*$/.test(val)) {
                        setFormData({ ...formData, totalSupply: val })
                      }
                    }}
                    onBlur={(e) => {
                      // Validate minimum on blur
                      const numValue = parseFloat(formData.totalSupply.replace(/,/g, '')) || 0
                      if (numValue > 0 && numValue < 10000000) {
                        setFormData({ ...formData, totalSupply: '10000000' })
                      }
                    }}
                    className="w-full px-4 py-2 border border-gray-500/30 rounded-lg bg-black/50 text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 transition-colors"
                    placeholder="10,000,000"
                    required
                  />
                  {formData.totalSupply && parseFloat(formData.totalSupply.replace(/,/g, '')) > 0 && parseFloat(formData.totalSupply.replace(/,/g, '')) < 10000000 && (
                    <p className="text-xs text-red-500 mt-1">Minimum total supply is 10,000,000</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-white mb-2">
                    Initial Liquidity (WSOMI)
                  </label>
                  <input
                    type="number"
                    value={formData.liquidityAmount}
                    onChange={(e) => {
                      const val = e.target.value
                      if (val === '' || parseFloat(val) >= 0) {
                        setFormData({ ...formData, liquidityAmount: val })
                      }
                    }}
                    className="w-full px-4 py-2 border border-gray-500/30 rounded-lg bg-black/50 text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 transition-colors"
                    placeholder="1000"
                    min="0"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-white mb-2">
                    Deployer Allocation (%)
                  </label>
                  <input
                    type="number"
                    value={formData.deployerAllocationPercent}
                    onChange={(e) => {
                      const val = e.target.value
                      const num = parseFloat(val)
                      if (val === '' || (num >= 0 && num <= 50)) {
                        setFormData({ ...formData, deployerAllocationPercent: val })
                      }
                    }}
                    className="w-full px-4 py-2 border border-gray-500/30 rounded-lg bg-black/50 text-white placeholder-gray-500 focus:outline-none focus:border-orange-500 transition-colors"
                    placeholder="10"
                    min="0"
                    max="50"
                    step="1"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-white mb-2">
                    Launch on Chains
                  </label>
                  <div className="space-y-2">
                    <label className="flex items-center gap-3 p-3 border border-gray-500/30 rounded-lg hover:bg-gray-500/10 cursor-pointer transition-colors">
                      <input
                        type="checkbox"
                        checked={formData.destinationChains.includes('base')}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setFormData({
                              ...formData,
                              destinationChains: [...formData.destinationChains, 'base']
                            })
                          } else {
                            setFormData({
                              ...formData,
                              destinationChains: formData.destinationChains.filter(c => c !== 'base')
                            })
                          }
                        }}
                        className="w-4 h-4 text-orange-500 bg-black border-gray-500 rounded focus:ring-orange-500 focus:ring-2"
                      />
                      <span className="text-white font-medium">Base Sepolia</span>
                    </label>
                  </div>
                  <p className="text-xs text-gray-400 mt-2">
                    <span className="text-orange-500 font-semibold">Punchpad</span> lets you launch tokens with unified prices across different chains
                  </p>
                </div>
              </div>

              <div className="pt-4 mt-6 border-t border-gray-500/20 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">WSOMI Balance:</span>
                  <span className="text-white font-semibold">{balance} WSOMI</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">STT Balance:</span>
                  <span className="text-white font-semibold">{nativeBalance} STT</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Launch Fee:</span>
                  <span className="text-orange-500 font-semibold">1 STT</span>
                </div>
              </div>
              {(() => {
                const balanceCheck = hasEnoughBalance(formData.liquidityAmount)
                if (balanceCheck.hasEnough || !formData.liquidityAmount) return null
                
                if (balanceCheck.missingWSOMI) {
                  return (
                    <p className="text-xs text-orange-500 mt-4">
                      Insufficient WSOMI balance. You need {formData.liquidityAmount} WSOMI, but you only have {balance} WSOMI.
                    </p>
                  )
                }
                
                if (balanceCheck.missingSTT) {
                  return (
                    <p className="text-xs text-orange-500 mt-4">
                      Insufficient STT balance. You need 1 STT for the launch fee, but you only have {nativeBalance} STT.
                    </p>
                  )
                }
                
                return (
                  <p className="text-xs text-orange-500 mt-4">
                    Insufficient balance. You need {formData.liquidityAmount} WSOMI and 1 STT.
                  </p>
                )
              })()}
            </div>

            <button
              type="submit"
              disabled={step !== 'form' || isPending || isConfirming || !hasEnoughBalance(formData.liquidityAmount).hasEnough}
              className="w-full py-3 px-4 text-white font-bold rounded-lg hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-xl border-2 border-green-700"
              style={{ backgroundColor: '#16a34a' }}
            >
              {step === 'approving'
                ? 'Approving WSOMI...'
                : step === 'launching' || isPending || isConfirming
                ? 'Launching Token...'
                : needsApproval(formData.liquidityAmount) && formData.liquidityAmount
                ? 'Approve & Launch Token'
                : 'Launch Token'}
            </button>

            {error && (
              <div className="bg-red-500/10 border border-gray-500/30 rounded-lg p-4">
                <p className="text-red-500 text-sm">
                  Error: {error.message || 'Transaction failed'}
                </p>
              </div>
            )}

            {step === 'success' && hash && (
              <div className="bg-green-500/10 border border-gray-500/30 rounded-lg p-4">
                <p className="text-green-500 text-sm mb-2">
                  Launch transaction submitted successfully!
                </p>
                <p className="text-gray-400 text-xs">
                  Transaction: {hash.slice(0, 10)}...{hash.slice(-8)}
                </p>
                <p className="text-gray-400 text-xs mt-2">
                  Base deployment in progress. Your token will be available on Base shortly.
                </p>
              </div>
            )}
          </form>
        )}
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
    abi: WSOMI_ABI,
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
        const balance = wsomiBalance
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
                  Max: {wsomiBalance ? formatEther(wsomiBalance) : '0'} WSOMI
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
            <span className="text-white font-semibold">{wsomiBalance ? formatEther(wsomiBalance) : '0'} WSOMI</span>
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
