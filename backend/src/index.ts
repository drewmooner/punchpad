import { config, CHAIN_IDS } from './config'
import { reactivitySDK, somniaWsClient, baseWsClient, baseRelayerClient, somniaRelayerClient, somniaPublicClient } from './clients'
import { getAllLaunchRecords, publishLaunch, publishChainDeployment, getTokenAddressForChain, getChainDeployments } from './streams'
import { deployTokenOnBase } from './deploy'
import { decodeEventLog, keccak256, toBytes, parseEther } from 'viem'
import { waitForTransactionReceipt } from 'viem/actions'

/**
 * Convert padded address (20 bytes) back to chain ID format
 * Removes leading zeros and ensures 0x prefix
 */
function addressToChainId(address: `0x${string}`): `0x${string}` {
  const hexWithoutPrefix = address.slice(2)
  // Remove leading zeros, but keep at least one digit
  const trimmed = hexWithoutPrefix.replace(/^0+/, '') || '0'
  return `0x${trimmed}` as `0x${string}`
}

/**
 * Check if a destination chain address matches a chain ID
 */
function matchesChainId(destinationChain: `0x${string}`, chainId: `0x${string}`): boolean {
  const normalizedChainId = addressToChainId(destinationChain)
  return normalizedChainId.toLowerCase() === chainId.toLowerCase()
}

// SomniaFactory ABI for event decoding
const SOMNIA_FACTORY_ABI = [
  {
    name: 'TokenLaunched',
    type: 'event',
    inputs: [
      { name: 'tokenAddress', type: 'address', indexed: true },
      { name: 'deployer', type: 'address', indexed: true },
      { name: 'name', type: 'string', indexed: false },
      { name: 'symbol', type: 'string', indexed: false },
      { name: 'totalSupply', type: 'uint256', indexed: false },
      { name: 'deployerAllocation', type: 'uint256', indexed: false },
      { name: 'liquidityAmount', type: 'uint256', indexed: false },
      { name: 'destinationChains', type: 'address[]', indexed: false },
    ],
  },
  {
    name: 'TokensLocked',
    type: 'event',
    inputs: [
      { name: 'tokenAddress', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'destinationChain', type: 'address', indexed: true },
      { name: 'recipient', type: 'address', indexed: true },
    ],
  },
] as const

// BaseTunnel ABI
const BASE_TUNNEL_ABI = [
  {
    name: 'mint',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'baseToken', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'recipient', type: 'address' },
    ],
    outputs: [],
  },
  {
    name: 'TokensBurned',
    type: 'event',
    inputs: [
      { name: 'somniaToken', type: 'address', indexed: true },
      { name: 'baseToken', type: 'address', indexed: true },
      { name: 'destinationChain', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'sender', type: 'address', indexed: true },
      { name: 'recipient', type: 'address', indexed: true },
    ],
  },
] as const

// SomniaFactory ABI for unlock function
const SOMNIA_FACTORY_FUNCTIONS_ABI = [
  {
    name: 'unlockFromTunnel',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'tokenAddress', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'recipient', type: 'address' },
    ],
    outputs: [],
  },
  {
    name: 'lockedBalances',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'tokenAddress', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const

interface TokenSubscription {
  somniaToken: `0x${string}`
  baseToken: `0x${string}` | null
  baseTunnel: `0x${string}` | null
  subscriptionId?: string
  baseSubscription?: any
}

const tokenSubscriptions = new Map<`0x${string}`, TokenSubscription>()

/**
 * Handle new token launch
 */
async function handleTokenLaunched(event: any) {
  try {
    console.log('handleTokenLaunched called with event:', {
      topics: event.result?.topics,
      data: event.result?.data,
      blockNumber: event.result?.blockNumber,
    })

    const decoded = decodeEventLog({
      abi: SOMNIA_FACTORY_ABI,
      data: event.result.data,
      topics: event.result.topics,
    })

    if (decoded.eventName !== 'TokenLaunched') {
      console.log('Event name mismatch:', decoded.eventName)
      return
    }

    const { tokenAddress, deployer, name, symbol, totalSupply, deployerAllocation, liquidityAmount, destinationChains } = decoded.args as any

    console.log(`\n=== NEW TOKEN LAUNCHED ===`)
    console.log(`Name: ${name}`)
    console.log(`Symbol: ${symbol}`)
    console.log(`Token Address: ${tokenAddress}`)
    console.log(`Deployer: ${deployer}`)
    console.log(`Total Supply: ${totalSupply}`)
    console.log(`Deployer Allocation: ${deployerAllocation}`)
    console.log(`Liquidity Amount: ${liquidityAmount}`)
    console.log(`Destination chains: ${destinationChains?.join(', ') || 'none'}`)
    console.log(`===========================\n`)

    // Publish launch record (basic token info)
    try {
      await publishLaunch({
        deployer,
        somniaToken: tokenAddress,
        name,
        symbol,
        totalSupply,
        initialLiquidity: liquidityAmount,
        launchTimestamp: BigInt(Math.floor(Date.now() / 1000)),
      })
      console.log('Published launch to Streams successfully')
    } catch (error: any) {
      console.error('Failed to publish launch to Streams:', error)
      console.error('Error details:', {
        message: error?.message,
        shortMessage: error?.shortMessage,
        details: error?.details,
      })
      // Continue with deployment even if publishing fails
    }

    // Deploy to chains specified in event
    const chainsToDeploy = destinationChains || []
    console.log(`Deploying token to ${chainsToDeploy.length} chains`)

    let baseTokenAddress: `0x${string}` | null = null

    for (const chainAddress of chainsToDeploy) {
      try {
        if (matchesChainId(chainAddress, CHAIN_IDS.BASE)) {
          // Deploy token on Base via BaseTokenFactory
          baseTokenAddress = await deployTokenOnBase({
            name,
            symbol,
            somniaTokenAddress: tokenAddress,
          })

          // Publish chain deployment record (somniaToken -> Base)
          // Use the chainAddress from event (already padded) instead of CHAIN_IDS.BASE
          await publishChainDeployment({
            somniaToken: tokenAddress,
            chainId: chainAddress, // Use the padded address from event
            chainTokenAddress: baseTokenAddress,
          })

          console.log(`Deployed ${name} on Base: ${baseTokenAddress}`)
        } else {
          console.warn(`Chain ${chainAddress} deployment not yet implemented for ${name}`)
        }
      } catch (error) {
        console.error(`Failed to deploy ${name} on chain ${chainAddress}:`, error)
        // Continue with other chains even if one fails
      }
    }

    // Note: TokensLocked events are now handled by global subscription
    // No need to create per-token subscriptions

    console.log(`Token ${name} fully deployed and subscribed`)
  } catch (error) {
    console.error('Error handling token launch:', error)
  }
}

/**
 * Deploy existing token to a new chain
 */
export async function deployTokenToChain(
  somniaToken: `0x${string}`,
  chainId: `0x${string}`
) {
  // Get launch data
  const launches = await getAllLaunchRecords()
  const launch = launches.find(l => l.somniaToken.toLowerCase() === somniaToken.toLowerCase())
  
  if (!launch) {
    throw new Error(`Token ${somniaToken} not found`)
  }

  // Check if already deployed to this chain
  const existingDeployment = await getTokenAddressForChain(somniaToken, chainId)
  if (existingDeployment) {
    throw new Error(`Token already deployed to chain ${chainId} at ${existingDeployment}`)
  }

  console.log(`Deploying ${launch.name} to chain ${chainId}`)

  // Deploy based on chain
  let chainTokenAddress: `0x${string}`
  
  if (matchesChainId(chainId, CHAIN_IDS.BASE)) {
    chainTokenAddress = await deployTokenOnBase({
      name: launch.name,
      symbol: launch.symbol,
      somniaTokenAddress: somniaToken,
    })
  } else {
    throw new Error(`Chain ${chainId} deployment not yet implemented`)
  }

  // Publish chain deployment record
  await publishChainDeployment({
    somniaToken,
    chainId,
    chainTokenAddress,
  })

  console.log(`Deployed ${launch.name} to chain ${chainId}: ${chainTokenAddress}`)
  return chainTokenAddress
}

/**
 * Subscribe to ALL TokensLocked events (single subscription for all tokens)
 */
async function subscribeToAllTokenLocks() {
  const tokenLockSelector = keccak256(toBytes('TokensLocked(address,uint256,address,address)'))

  const subscription = await reactivitySDK.subscribe({
    ethCalls: [],
    eventContractSources: [config.contracts.somniaFactory],
    topicOverrides: [
      tokenLockSelector, // Filter by event selector only - catches all tokens
    ],
    onData: async (data: any) => {
      try {
        const decoded = decodeEventLog({
          abi: SOMNIA_FACTORY_ABI,
          data: data.result.data,
          topics: data.result.topics,
        })

        if (decoded.eventName === 'TokensLocked') {
          const { tokenAddress, amount, destinationChain, recipient } = decoded.args as any
          console.log(`📥 Received TokensLocked: ${tokenAddress} | Amount: ${amount} | Chain: ${destinationChain} | Recipient: ${recipient}`)
          await handleTokensLocked(tokenAddress, amount, destinationChain, recipient)
        }
      } catch (error) {
        console.error('Error handling TokensLocked:', error)
      }
    },
    onError: (error: Error) => {
      console.error('TokensLocked subscription error:', error)
    },
  })

  console.log(`Subscribed to ALL TokensLocked events on factory ${config.contracts.somniaFactory}`)
  return subscription
}

/**
 * Subscribe to TokensLocked events for a specific token (legacy - kept for reference)
 * @deprecated Use subscribeToAllTokenLocks() instead
 */
async function subscribeToTokenLock(
  somniaToken: `0x${string}`,
  baseToken: `0x${string}`
) {
  // This function is kept for backward compatibility but is no longer used
  // All tokens are now handled by the global subscription
  console.log(`Note: Per-token subscription for ${somniaToken} is deprecated. Using global subscription.`)
}

// Use chain IDs from config
const BASE_CHAIN_ID = CHAIN_IDS.BASE
const SOMNIA_CHAIN_ID = CHAIN_IDS.SOMNIA

/**
 * Handle TokensLocked event - mint on destination chain
 */
async function handleTokensLocked(
  tokenAddress: `0x${string}`,
  amount: bigint,
  destinationChain: `0x${string}`,
  recipient: `0x${string}`
) {
  // Normalize destination chain ID to bytes32 format for lookup
  // Event provides chain ID as 20-byte address, but Streams stores as 32-byte bytes32
  const chainIdHex = destinationChain.startsWith('0x') ? destinationChain.slice(2) : destinationChain
  const normalizedChainId = `0x${chainIdHex.padStart(64, '0')}` as `0x${string}`

  // Lookup token address for destination chain from Data Streams
  const chainTokenAddress = await getTokenAddressForChain(tokenAddress, normalizedChainId)
  if (!chainTokenAddress) {
    console.error(`❌ No token found for ${tokenAddress} on chain ${normalizedChainId}. Skipping mint.`)
    return
  }
  
  console.log(`🔍 Found Base token: ${chainTokenAddress}`)

  // Route based on destination chain
  if (matchesChainId(destinationChain, BASE_CHAIN_ID)) {
    // Mint on Base
    const tunnelAddress = config.contracts.baseTunnel
    
    if (!tunnelAddress || tunnelAddress === '0x0000000000000000000000000000000000000000') {
      console.error(`No Base tunnel configured`)
      return
    }

    // Call BaseTunnel.mint(amount, recipient) on Base
    try {
      console.log(`🔄 Minting ${amount} tokens to ${recipient} on Base...`)
      const hash = await baseRelayerClient.writeContract({
        address: tunnelAddress,
        abi: BASE_TUNNEL_ABI,
        functionName: 'mint',
        args: [chainTokenAddress, amount, recipient],
      })

      const receipt = await waitForTransactionReceipt(baseRelayerClient, { hash })
      console.log(`✅ Minted ${amount} tokens on Base: ${hash}`)
    } catch (error) {
      console.error(`❌ Failed to mint tokens on Base:`, error)
      throw error
    }
  } else {
    // Future: Handle other chains (BSC, etc.)
    console.log(`Destination chain ${destinationChain} not yet supported - token would be ${chainTokenAddress}`)
  }
}

/**
 * Subscribe to TokensBurned on Base tunnel (single subscription for all tokens)
 */
async function subscribeToBaseBurn() {
  const tunnelAddress = config.contracts.baseTunnel

  if (!tunnelAddress || tunnelAddress === '0x0000000000000000000000000000000000000000') {
    console.error('BaseTunnel address not configured')
    return
  }

  // Use viem's watchContractEvent for Base WebSocket subscription
  const unwatch = baseWsClient.watchContractEvent({
    address: tunnelAddress,
    abi: BASE_TUNNEL_ABI,
    eventName: 'TokensBurned',
    onLogs: async (logs) => {
      for (const log of logs) {
        try {
          const { somniaToken, amount, sender, recipient } = log.args as any
          await handleTokensBurned(somniaToken, amount, sender, recipient)
        } catch (error) {
          console.error('Error handling TokensBurned:', error)
        }
      }
    },
    onError: (error) => {
      console.error('Base WebSocket subscription error:', error)
    },
  })

  console.log(`Subscribed to TokensBurned on BaseTunnel ${tunnelAddress}`)
  return unwatch
}

/**
 * Handle TokensBurned event - unlock on Somnia
 */
async function handleTokensBurned(
  somniaToken: `0x${string}`,
  amount: bigint,
  sender: `0x${string}`,
  recipient: `0x${string}`
) {
  console.log(`Burning ${amount} tokens on Base, unlocking on Somnia for ${recipient}`)

  try {
    // Check locked balance on Somnia (off-chain check)
    const lockedBalance = await somniaPublicClient.readContract({
      address: config.contracts.somniaFactory,
      abi: SOMNIA_FACTORY_FUNCTIONS_ABI,
      functionName: 'lockedBalances',
      args: [somniaToken],
    })

    if (lockedBalance < amount) {
      console.error(`Insufficient locked balance: ${lockedBalance} < ${amount}`)
      return
    }

    // Call SomniaFactory.unlockFromTunnel(somniaToken, amount, recipient) on Somnia
    console.log(`Unlocking ${amount} of ${somniaToken} for ${recipient} on Somnia`)
    
    const hash = await somniaRelayerClient.writeContract({
      address: config.contracts.somniaFactory,
      abi: SOMNIA_FACTORY_FUNCTIONS_ABI,
      functionName: 'unlockFromTunnel',
      args: [somniaToken, amount, recipient],
    })

    const receipt = await waitForTransactionReceipt(somniaRelayerClient, { hash })
    console.log(`Successfully unlocked tokens on Somnia: ${hash}`)
  } catch (error) {
    console.error(`Failed to unlock tokens on Somnia:`, error)
    throw error
  }
}

/**
 * Rehydrate subscriptions from Streams on boot
 */
async function rehydrateSubscriptions() {
  console.log('Rehydrating subscriptions from Streams...')

  const records = await getAllLaunchRecords()
  console.log(`Found ${records.length} past launches`)

  // Note: We no longer create per-token subscriptions
  // All TokensLocked events are handled by a single global subscription
  console.log('Rehydration complete (using global TokensLocked subscription)')
}

/**
 * Main worker function
 */
async function main() {
  console.log('Starting Punchpad Worker...')
  console.log('Config:', {
    somniaRpc: config.somnia.rpcUrl,
    baseRpc: config.base.rpcUrl,
    factory: config.contracts.somniaFactory,
  })

  // Rehydrate subscriptions
  await rehydrateSubscriptions()

  // Subscribe to new TokenLaunched events on Somnia
  // Event signature: TokenLaunched(address,address,string,string,uint256,uint256,uint256,address[])
  // Note: Event signature hash only includes non-indexed parameters in the signature
  // Since tokenAddress and deployer are indexed, they're in topics, not the signature
  const tokenLaunchedSelector = keccak256(toBytes('TokenLaunched(address,address,string,string,uint256,uint256,uint256,address[])'))

  console.log('Creating TokenLaunched subscription...')
  console.log('Event selector:', tokenLaunchedSelector)
  console.log('Factory address:', config.contracts.somniaFactory)
  
  const subscription = await reactivitySDK.subscribe({
    ethCalls: [],
    eventContractSources: [config.contracts.somniaFactory],
    topicOverrides: [tokenLaunchedSelector],
    onData: (data: any) => {
      console.log('Received TokenLaunched event data:', {
        topics: data.result.topics,
        data: data.result.data,
        blockNumber: data.result.blockNumber,
      })
      handleTokenLaunched(data)
    },
    onError: (error: Error) => {
      console.error('TokenLaunched subscription error:', error)
    },
  })
  
  console.log('TokenLaunched subscription created successfully')

  // Subscribe to ALL TokensLocked events (single subscription for all tokens)
  await subscribeToAllTokenLocks()

  // Subscribe to TokensBurned on Base (single subscription for all tokens)
  await subscribeToBaseBurn()

  console.log('Worker started. Listening for events...')
}

// Start worker
main().catch((error) => {
  console.error('Fatal error:', error)
  process.exit(1)
})

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('Shutting down...')
  // Unsubscribe from all subscriptions
  tokenSubscriptions.forEach((sub) => {
    if (sub.subscriptionId) {
      // TODO: Unsubscribe
    }
  })
  process.exit(0)
})
