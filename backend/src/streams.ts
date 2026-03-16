import { streamsSDK } from './clients'
import { config } from './config'
import { keccak256, toBytes, concat, toHex, getAddress } from 'viem'
import { SchemaEncoder } from '@somnia-chain/streams'

// Zero bytes32 constant (64 zeros)
const zeroBytes32 = '0x0000000000000000000000000000000000000000000000000000000000000000' as `0x${string}`

// Launch schema - basic token info (no chain-specific data)
// Using uint256 for totalSupply and initialLiquidity to support large token amounts (18 decimals)
// Using uint64 for launchTimestamp (Unix timestamp fits in uint64)
// Note: Schema name includes version to avoid conflicts when schema changes
export const LAUNCH_SCHEMA = 'address deployer, address somniaToken, string name, string symbol, uint256 totalSupply, uint256 initialLiquidity, uint64 launchTimestamp'
export const LAUNCH_SCHEMA_NAME = 'punchpad-launch-v2' // Versioned name to avoid NameAlreadyUsed

// Chain deployment schema - maps somniaToken to chain-specific token addresses
// Note: chainId is stored as bytes32 (padded address) to match contract expectations
export const CHAIN_DEPLOYMENT_SCHEMA = 'address somniaToken, bytes32 chainId, address chainTokenAddress'
export const CHAIN_DEPLOYMENT_SCHEMA_NAME = 'punchpad-chain-deployment-v2' // Versioned name to avoid NameAlreadyUsed

// Schema encoders (initialized once)
const launchSchemaEncoder = new SchemaEncoder(LAUNCH_SCHEMA)
const chainDeploymentSchemaEncoder = new SchemaEncoder(CHAIN_DEPLOYMENT_SCHEMA)

export interface LaunchStreamData {
  deployer: `0x${string}`
  somniaToken: `0x${string}`
  name: string
  symbol: string
  totalSupply: bigint
  initialLiquidity: bigint
  launchTimestamp: bigint
}

export interface ChainDeploymentData {
  somniaToken: `0x${string}`
  chainId: `0x${string}` // Chain identifier (e.g., Base chain ID)
  chainTokenAddress: `0x${string}` // Token address on that chain
}

/**
 * Register schemas if not already registered
 */
export async function ensureSchemasRegistered() {
  // Register launch schema
  const launchSchemaIdResult = await streamsSDK.streams.computeSchemaId(LAUNCH_SCHEMA)
  if (!launchSchemaIdResult || launchSchemaIdResult instanceof Error || typeof launchSchemaIdResult !== 'string') {
    throw new Error('Failed to compute launch schema ID')
  }
  const launchSchemaId = launchSchemaIdResult as `0x${string}`

  const isLaunchSchemaRegistered = await streamsSDK.streams.isDataSchemaRegistered(launchSchemaId)
  if (!isLaunchSchemaRegistered) {
    console.log('Registering launch schema...')
    try {
      const tx = await streamsSDK.streams.registerDataSchemas([
        {
          schemaName: LAUNCH_SCHEMA_NAME,
          schema: LAUNCH_SCHEMA,
          parentSchemaId: zeroBytes32 as `0x${string}`,
        },
      ], true) // ignoreRegisteredSchemas = true
      if (tx && typeof tx === 'string') {
        console.log('Launch schema registered:', tx)
      } else if (tx instanceof Error) {
        throw tx
      } else {
        console.log('Launch schema registration result:', tx)
      }
    } catch (error: any) {
      // If NameAlreadyUsed, log warning but continue - schema might be registered with different ID
      if (error?.shortMessage?.includes('NameAlreadyUsed')) {
        console.warn('⚠ Schema name already used. If this is a new schema version, update LAUNCH_SCHEMA_NAME.')
        console.warn('Continuing anyway - schema may already be registered with different ID.')
      } else {
        throw error
      }
    }
  }

  // Register chain deployment schema
  const chainDeploymentSchemaIdResult = await streamsSDK.streams.computeSchemaId(CHAIN_DEPLOYMENT_SCHEMA)
  if (!chainDeploymentSchemaIdResult || chainDeploymentSchemaIdResult instanceof Error || typeof chainDeploymentSchemaIdResult !== 'string') {
    throw new Error('Failed to compute chain deployment schema ID')
  }
  const chainDeploymentSchemaId = chainDeploymentSchemaIdResult as `0x${string}`

  const isChainDeploymentSchemaRegistered = await streamsSDK.streams.isDataSchemaRegistered(chainDeploymentSchemaId)
  if (!isChainDeploymentSchemaRegistered) {
    console.log('Registering chain deployment schema...')
    try {
      const tx = await streamsSDK.streams.registerDataSchemas([
        {
          schemaName: CHAIN_DEPLOYMENT_SCHEMA_NAME,
          schema: CHAIN_DEPLOYMENT_SCHEMA,
          parentSchemaId: zeroBytes32 as `0x${string}`,
        },
      ], true) // ignoreRegisteredSchemas = true
      if (tx && typeof tx === 'string') {
        console.log('Chain deployment schema registered:', tx)
      } else if (tx instanceof Error) {
        throw tx
      } else {
        console.log('Chain deployment schema registration result:', tx)
      }
    } catch (error: any) {
      if (error?.shortMessage?.includes('NameAlreadyUsed')) {
        console.warn('⚠ Schema name already used. If this is a new schema version, update CHAIN_DEPLOYMENT_SCHEMA_NAME.')
        console.warn('Continuing anyway - schema may already be registered with different ID.')
      } else {
        throw error
      }
    }
  }

  return { launchSchemaId, chainDeploymentSchemaId }
}

/**
 * Publish launch record to Data Streams (basic token info)
 */
export async function publishLaunch(data: LaunchStreamData) {
  const { launchSchemaId } = await ensureSchemasRegistered()
  if (!launchSchemaId) {
    throw new Error('Launch schema ID not available')
  }

  // Ensure addresses are properly checksummed
  const deployer = getAddress(data.deployer)
  const somniaToken = getAddress(data.somniaToken)
  
  console.log('Encoding launch data:', {
    deployer,
    somniaToken,
    name: data.name,
    symbol: data.symbol,
    totalSupply: data.totalSupply.toString(),
    initialLiquidity: data.initialLiquidity.toString(),
    launchTimestamp: data.launchTimestamp.toString(),
  })
  
  // Encode using SchemaEncoder (as per SDK docs)
  const encoded = launchSchemaEncoder.encodeData([
    { name: 'deployer', value: deployer, type: 'address' },
    { name: 'somniaToken', value: somniaToken, type: 'address' },
    { name: 'name', value: data.name, type: 'string' },
    { name: 'symbol', value: data.symbol, type: 'string' },
    { name: 'totalSupply', value: data.totalSupply.toString(), type: 'uint256' },
    { name: 'initialLiquidity', value: data.initialLiquidity.toString(), type: 'uint256' },
    { name: 'launchTimestamp', value: data.launchTimestamp.toString(), type: 'uint64' },
  ])

  console.log('Encoded data length:', encoded.length)
  console.log('Schema ID:', launchSchemaId)

  // Use unique ID based on somnia token address
  // SDK requires id to be bytes32 (32 bytes), so pad the address
  const dataId = toHex(toBytes(somniaToken), { size: 32 })

  try {
    const tx = await streamsSDK.streams.set([
      {
        id: dataId,
        schemaId: launchSchemaId as `0x${string}`,
        data: encoded,
      },
    ])

    console.log('Published launch to Streams:', tx)
    return tx
  } catch (error: any) {
    console.error('Error in streams.set:', {
      message: error?.message,
      shortMessage: error?.shortMessage,
      details: error?.details,
      stack: error?.stack,
    })
    throw error
  }
}

/**
 * Publish chain deployment record (maps somniaToken to chain token address)
 * Can be called multiple times to add more chains later
 */
export async function publishChainDeployment(data: ChainDeploymentData) {
  const { chainDeploymentSchemaId } = await ensureSchemasRegistered()
  if (!chainDeploymentSchemaId) {
    throw new Error('Chain deployment schema ID not available')
  }

  // Convert chainId address to bytes32 (exactly 32 bytes = 64 hex chars)
  // chainId comes in as a padded address (40 hex chars = 20 bytes), need to pad to 64 hex chars (32 bytes)
  const chainIdHex = data.chainId.startsWith('0x') ? data.chainId.slice(2) : data.chainId
  
  // Ensure input is not longer than 40 hex chars (20 bytes = address size)
  if (chainIdHex.length > 40) {
    throw new Error(`Invalid chainId: too long (${chainIdHex.length} hex chars). Expected max 40 for address format.`)
  }
  
  // Pad to exactly 64 hex chars (32 bytes) - left pad with zeros
  const chainIdBytes32 = `0x${chainIdHex.padStart(64, '0')}` as `0x${string}`
  
  // Validate final length
  if (chainIdBytes32.length !== 66) { // 0x + 64 hex chars
    throw new Error(`Invalid chainId bytes32: expected 66 chars (0x + 64 hex), got ${chainIdBytes32.length} for ${data.chainId}`)
  }

  // Ensure addresses are properly checksummed
  const somniaToken = getAddress(data.somniaToken)
  const chainTokenAddress = getAddress(data.chainTokenAddress)
  
  // Encode using SchemaEncoder (as per SDK docs)
  const encoded = chainDeploymentSchemaEncoder.encodeData([
    { name: 'somniaToken', value: somniaToken, type: 'address' },
    { name: 'chainId', value: chainIdBytes32, type: 'bytes32' },
    { name: 'chainTokenAddress', value: chainTokenAddress, type: 'address' },
  ])

  // Use composite key: keccak256(somniaToken + chainId)
  // This allows multiple chains per token (append-only friendly)
  const compositeKey = keccak256(
    concat([
      toBytes(somniaToken),
      toBytes(data.chainId),
    ])
  )

  const tx = await streamsSDK.streams.set([
    {
      id: compositeKey,
      schemaId: chainDeploymentSchemaId as `0x${string}`,
      data: encoded,
    },
  ])

  console.log(`Published chain deployment: ${somniaToken} -> ${data.chainId} (${chainTokenAddress})`)
  return tx
}

/**
 * Read all launch records from Streams
 */
export async function getAllLaunchRecords(): Promise<LaunchStreamData[]> {
  const schemaId = await streamsSDK.streams.computeSchemaId(LAUNCH_SCHEMA)
  if (!schemaId || typeof schemaId !== 'string') {
    return []
  }

  const data = await streamsSDK.streams.getAllPublisherDataForSchema(
    schemaId as `0x${string}`,
    config.platformPublisher
  )

  if (!data || !Array.isArray(data)) {
    return []
  }

  // Decode records - SDK returns decoded data as array of objects with name/value/type
  return data.map((record: any, index: number) => {
    if (Array.isArray(record) && record.length >= 7) {
      // Check if it's decoded format (objects with name/value/type) or flat array
      if (record[0] && typeof record[0] === 'object' && 'name' in record[0]) {
        // Debug: log first record to see structure
        if (index === 0) {
          console.log('First record structure:', JSON.stringify(record.slice(0, 3), null, 2))
        }
        // Decoded format: array of {name, value: {name, type, value}, type} objects
        // The actual value is nested in value.value
        const getValue = (name: string) => {
          const item = record.find((r: any) => r.name === name)
          if (!item) return null
          // Handle nested value structure
          if (item.value && typeof item.value === 'object' && 'value' in item.value) {
            return item.value.value
          }
          return item.value
        }
        
        const deployer = getValue('deployer') as `0x${string}`
        const somniaToken = getValue('somniaToken') as `0x${string}`
        const name = getValue('name') as string
        const symbol = getValue('symbol') as string
        const totalSupplyValue = getValue('totalSupply')
        const initialLiquidityValue = getValue('initialLiquidity')
        const launchTimestampValue = getValue('launchTimestamp')
        
        // Helper to safely convert to BigInt
        const toBigInt = (val: any): bigint => {
          if (val === null || val === undefined) return BigInt(0)
          if (typeof val === 'bigint') return val
          if (typeof val === 'number') return BigInt(val)
          if (typeof val === 'string') return BigInt(val)
          if (typeof val === 'object' && 'toString' in val) return BigInt(val.toString())
          return BigInt(String(val))
        }
        
        const totalSupply = toBigInt(totalSupplyValue)
        const initialLiquidity = toBigInt(initialLiquidityValue)
        const launchTimestamp = toBigInt(launchTimestampValue)
        
        return {
          deployer,
          somniaToken,
          name,
          symbol,
          totalSupply,
          initialLiquidity,
          launchTimestamp,
        }
      } else {
        // Flat array format (legacy)
        return {
          deployer: record[0] as `0x${string}`,
          somniaToken: record[1] as `0x${string}`,
          name: record[2] as string,
          symbol: record[3] as string,
          totalSupply: BigInt(String(record[4])),
          initialLiquidity: BigInt(String(record[5])),
          launchTimestamp: BigInt(String(record[6])),
        }
      }
    }
    return null
  }).filter((r): r is LaunchStreamData => r !== null)
}

/**
 * Get all chain deployments for a specific token
 */
export async function getChainDeployments(somniaToken: `0x${string}`): Promise<ChainDeploymentData[]> {
  const schemaId = await streamsSDK.streams.computeSchemaId(CHAIN_DEPLOYMENT_SCHEMA)
  if (!schemaId || typeof schemaId !== 'string') {
    return []
  }

  const data = await streamsSDK.streams.getAllPublisherDataForSchema(
    schemaId as `0x${string}`,
    config.platformPublisher
  )

  if (!data || !Array.isArray(data)) {
    return []
  }

  // Decode records and filter by somniaToken
  return data
    .map((record: any) => {
      if (Array.isArray(record) && record.length >= 3) {
        // Check if it's decoded format (objects with name/value/type) or flat array
        if (record[0] && typeof record[0] === 'object' && 'name' in record[0]) {
          // Decoded format: array of {name, value: {name, type, value}, type} objects
          const getValue = (name: string) => {
            const item = record.find((r: any) => r.name === name)
            if (!item) return null
            // Handle nested value structure
            if (item.value && typeof item.value === 'object' && 'value' in item.value) {
              return item.value.value
            }
            return item.value
          }
          
          const somniaTokenValue = getValue('somniaToken') as `0x${string}`
          const chainIdValue = getValue('chainId') as `0x${string}`
          const chainTokenAddressValue = getValue('chainTokenAddress') as `0x${string}`
          
          return {
            somniaToken: somniaTokenValue,
            chainId: chainIdValue,
            chainTokenAddress: chainTokenAddressValue,
          }
        } else {
          // Flat array format (legacy)
          return {
            somniaToken: record[0] as `0x${string}`,
            chainId: record[1] as `0x${string}`,
            chainTokenAddress: record[2] as `0x${string}`,
          }
        }
      }
      return null
    })
    .filter((r): r is ChainDeploymentData => r !== null && r.somniaToken.toLowerCase() === somniaToken.toLowerCase())
}

/**
 * Normalize chain ID to bytes32 format (64 hex chars)
 */
function normalizeChainIdToBytes32(chainId: `0x${string}`): `0x${string}` {
  const hex = chainId.startsWith('0x') ? chainId.slice(2) : chainId
  // Pad to exactly 64 hex chars (32 bytes)
  return `0x${hex.padStart(64, '0')}` as `0x${string}`
}

/**
 * Get token address for a specific chain
 */
export async function getTokenAddressForChain(
  somniaToken: `0x${string}`,
  chainId: `0x${string}`
): Promise<`0x${string}` | null> {
  const deployments = await getChainDeployments(somniaToken)
  // Normalize both chain IDs to bytes32 for comparison
  const normalizedChainId = normalizeChainIdToBytes32(chainId)
  const deployment = deployments.find(d => {
    const normalizedStored = normalizeChainIdToBytes32(d.chainId as `0x${string}`)
    return normalizedStored.toLowerCase() === normalizedChainId.toLowerCase()
  })
  return deployment?.chainTokenAddress || null
}
