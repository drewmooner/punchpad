import { baseRelayerClient, basePublicClient } from './clients'
import { config } from './config'
import { encodeFunctionData, parseEther, decodeEventLog } from 'viem'
import { waitForTransactionReceipt } from 'viem/actions'

// Contract ABIs
const PUNCHPAD_TOKEN_ABI = [
  {
    name: 'constructor',
    type: 'constructor',
    inputs: [
      { name: 'name', type: 'string' },
      { name: 'symbol', type: 'string' },
      { name: 'initialOwner', type: 'address' },
    ],
  },
] as const

const BASE_TOKEN_FACTORY_ABI = [
  {
    name: 'deployToken',
    type: 'function',
    inputs: [
      { name: 'name', type: 'string' },
      { name: 'symbol', type: 'string' },
      { name: 'somniaTokenAddress', type: 'address' },
    ],
    outputs: [{ name: 'baseToken', type: 'address' }],
  },
  {
    name: 'TokenDeployed',
    type: 'event',
    inputs: [
      { name: 'somniaToken', type: 'address', indexed: true },
      { name: 'baseToken', type: 'address', indexed: true },
      { name: 'name', type: 'string', indexed: false },
      { name: 'symbol', type: 'string', indexed: false },
    ],
  },
] as const

// Contract bytecode (in production, load from compiled artifacts)
// These are placeholders - you'll need to compile contracts and use actual bytecode
const PUNCHPAD_TOKEN_BYTECODE = '0x' // TODO: Add compiled bytecode

export interface DeployTokenParams {
  name: string
  symbol: string
  somniaTokenAddress: `0x${string}`
}

/**
 * Deploy token on Base using BaseTokenFactory
 */
export async function deployTokenOnBase(params: DeployTokenParams): Promise<`0x${string}`> {
  const { name, symbol, somniaTokenAddress } = params

  // Get BaseTokenFactory address from config
  const baseTokenFactoryAddress = config.contracts.baseTokenFactory as `0x${string}`
  if (!baseTokenFactoryAddress || baseTokenFactoryAddress === '0x0000000000000000000000000000000000000000') {
    throw new Error('BaseTokenFactory address not configured')
  }

  // Call deployToken on BaseTokenFactory
  const hash = await baseRelayerClient.writeContract({
    address: baseTokenFactoryAddress,
    abi: BASE_TOKEN_FACTORY_ABI,
    functionName: 'deployToken',
    args: [name, symbol, somniaTokenAddress],
  })

  // Wait for transaction
  const receipt = await waitForTransactionReceipt(basePublicClient, { hash })
  
  // Parse logs to get baseToken address from TokenDeployed event
  const tokenDeployedEvent = receipt.logs
    .map((log) => {
      try {
        return decodeEventLog({
          abi: BASE_TOKEN_FACTORY_ABI,
          data: log.data,
          topics: log.topics,
        })
      } catch {
        return null
      }
    })
    .find((decoded) => decoded && decoded.eventName === 'TokenDeployed')

  if (!tokenDeployedEvent || tokenDeployedEvent.eventName !== 'TokenDeployed') {
    throw new Error(`TokenDeployed event not found in transaction ${hash}`)
  }

  const baseTokenAddress = (tokenDeployedEvent.args as any).baseToken as `0x${string}`
  
  if (!baseTokenAddress || baseTokenAddress === '0x0000000000000000000000000000000000000000') {
    throw new Error(`Invalid baseToken address from event: ${baseTokenAddress}`)
  }
  
  console.log(`Deployed token on Base via factory: ${hash}`)
  console.log(`Base token address: ${baseTokenAddress}`)
  
  return baseTokenAddress
}
