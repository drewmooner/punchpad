'use client'

import { useEffect, useState } from 'react'
import { Navbar } from '@/components/navbar'
import { LaunchCard } from '@/components/launch-card'
import { getAllLaunchRecords, getLaunchWithChains, LaunchRecordWithChains } from '@/lib/streams/queries'
import { ChevronDown } from 'lucide-react'
import { getChainName } from '@/lib/utils/chain-names'

export default function Dashboard() {
  const [launches, setLaunches] = useState<LaunchRecordWithChains[]>([])
  const [filteredLaunches, setFilteredLaunches] = useState<LaunchRecordWithChains[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedChain, setSelectedChain] = useState<string>('all')
  const [showChainDropdown, setShowChainDropdown] = useState(false)

  useEffect(() => {
    const fetchLaunches = async () => {
      try {
        setIsLoading(true)
        const allLaunches = await getAllLaunchRecords()
        // Fetch chain deployments for each launch
        const launchesWithChains = await Promise.all(
          allLaunches.map(launch => getLaunchWithChains(launch.somniaToken))
        )
        const validLaunches = launchesWithChains.filter((l): l is LaunchRecordWithChains => l !== null)
        setLaunches(validLaunches)
        setError(null)
      } catch (err) {
        console.error('Error fetching launches:', err)
        setError('Failed to load launches')
        // Fallback to empty array
        setLaunches([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchLaunches()

    // Poll for updates every 30 seconds (less aggressive)
    const interval = setInterval(fetchLaunches, 30000)
    return () => clearInterval(interval)
  }, [])

  // Filter launches based on selected chain
  useEffect(() => {
    if (selectedChain === 'all') {
      setFilteredLaunches(launches)
    } else {
      setFilteredLaunches(launches.filter(launch => 
        launch.chainDeployments.some(d => d.chainId.toLowerCase() === selectedChain.toLowerCase())
      ))
    }
  }, [launches, selectedChain])

  return (
    <div className="min-h-screen bg-black">
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">
              <span className="text-orange-500" style={{ fontFamily: 'Comic Sans MS, cursive' }}>Token Launches</span>
            </h1>
            <p className="text-gray-400">
              All tokens launched on <span className="text-orange-500 font-semibold">Punchpad</span>
            </p>
          </div>
          
          <div className="relative">
            <button
              onClick={() => setShowChainDropdown(!showChainDropdown)}
              className="flex items-center gap-2 px-4 py-2 bg-black/80 backdrop-blur-sm border border-gray-500/30 rounded-lg text-white hover:bg-gray-500/10 transition-colors"
            >
              <span>
                {selectedChain === 'all' 
                  ? 'All Chains' 
                  : getChainName(selectedChain)}
              </span>
              <ChevronDown className={`w-4 h-4 transition-transform ${showChainDropdown ? 'rotate-180' : ''}`} />
            </button>
            
            {showChainDropdown && (
              <>
                <div 
                  className="fixed inset-0 z-10" 
                  onClick={() => setShowChainDropdown(false)}
                />
                <div className="absolute right-0 mt-2 bg-black/80 backdrop-blur-sm border border-gray-500/30 rounded-lg overflow-hidden z-20 min-w-[160px]">
                  <button
                    onClick={() => {
                      setSelectedChain('all')
                      setShowChainDropdown(false)
                    }}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-500/10 transition-colors ${
                      selectedChain === 'all' ? 'text-orange-500 bg-orange-500/10' : 'text-white'
                    }`}
                  >
                    All Chains
                  </button>
                  <button
                    onClick={() => {
                      setSelectedChain('0xC4A8')
                      setShowChainDropdown(false)
                    }}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-500/10 transition-colors ${
                      selectedChain === '0xC4A8' ? 'text-orange-500 bg-orange-500/10' : 'text-white'
                    }`}
                  >
                    Somnia
                  </button>
                  <button
                    onClick={() => {
                      setSelectedChain('0x14A34')
                      setShowChainDropdown(false)
                    }}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-500/10 transition-colors ${
                      selectedChain === '0x14A34' ? 'text-orange-500 bg-orange-500/10' : 'text-white'
                    }`}
                  >
                    Base Sepolia
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {isLoading && (
          <div className="text-center py-12">
            <p className="text-gray-400">Loading launches...</p>
          </div>
        )}

        {error && (
          <div className="bg-red-500/10 border border-gray-500/30 rounded-lg p-4 mb-6">
            <p className="text-red-500 text-sm">{error}</p>
            <p className="text-gray-400 text-xs mt-2">
              Make sure Data Streams is configured with NEXT_PUBLIC_PLATFORM_PUBLISHER_ADDRESS
            </p>
          </div>
        )}

        {!isLoading && !error && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredLaunches.map((launch) => (
                <LaunchCard
                  key={launch.somniaToken}
                  launch={{
                    somniaToken: launch.somniaToken,
                    baseToken: launch.chainDeployments.find(d => {
                      // Normalize chainId for comparison (handles bytes32 padding)
                      const normalized = d.chainId.toLowerCase().replace(/^0x0+/, '0x') || '0x0'
                      return normalized === '0x14a34' || normalized === '0x14a34'
                    })?.chainTokenAddress || '',
                    name: launch.name,
                    symbol: launch.symbol,
                    deployer: launch.deployer,
                    initialLiquidity: launch.initialLiquidity.toString(),
                    launchTimestamp: Number(launch.launchTimestamp) * 1000, // Convert to milliseconds
                    txHash: '', // Not stored in Streams
                    chainDeployments: launch.chainDeployments,
                  }}
                />
              ))}
            </div>

            {filteredLaunches.length === 0 && (
              <div className="text-center py-12">
                <p className="text-gray-400">
                  {launches.length === 0 
                    ? 'No launches yet. Be the first to launch a token!'
                    : `No tokens found on ${selectedChain === 'all' ? 'selected chains' : getChainName(selectedChain)}.`}
                </p>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}
