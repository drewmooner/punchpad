'use client'

import { createStreamsSDK, PLATFORM_PUBLISHER, LAUNCH_SCHEMA, CHAIN_DEPLOYMENT_SCHEMA } from './client'
import { keccak256, toBytes, concat } from 'viem'

export interface LaunchRecord {
  deployer: string
  somniaToken: string
  name: string
  symbol: string
  totalSupply: bigint
  initialLiquidity: bigint
  launchTimestamp: bigint
}

export interface ChainDeployment {
  somniaToken: string
  chainId: string
  chainTokenAddress: string
}

export async function getAllLaunchRecords(): Promise<LaunchRecord[]> {
  if (!PLATFORM_PUBLISHER) {
    console.error('❌ Platform publisher address not configured. Set NEXT_PUBLIC_PLATFORM_PUBLISHER_ADDRESS in .env')
    return []
  }

  try {
    const sdk = createStreamsSDK()
    
    // Get schema ID
    const schemaIdResult = await sdk.streams.computeSchemaId(LAUNCH_SCHEMA)
    if (!schemaIdResult || typeof schemaIdResult !== 'string') {
      console.error('❌ Failed to compute schema ID:', schemaIdResult)
      return []
    }
    
    const schemaId = schemaIdResult as `0x${string}`

    // Get all launch records for this publisher
    // Pass schemaId directly (not as object with schema)
    const data = await sdk.streams.getAllPublisherDataForSchema(
      schemaId,
      PLATFORM_PUBLISHER
    )

    if (!data || !Array.isArray(data)) {
      return []
    }

    // Decode the records - SDK returns decoded data as array of objects with name/value/type
    const result = data.map((record: any) => {
      if (Array.isArray(record) && record.length >= 7) {
        // Check if it's decoded format (objects with name/value/type) or flat array
        if (record[0] && typeof record[0] === 'object' && 'name' in record[0]) {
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
          
          // Helper to safely convert to BigInt
          const toBigInt = (val: any): bigint => {
            if (val === null || val === undefined) return BigInt(0)
            if (typeof val === 'bigint') return val
            if (typeof val === 'number') return BigInt(val)
            if (typeof val === 'string') return BigInt(val)
            if (typeof val === 'object' && 'toString' in val) return BigInt(val.toString())
            return BigInt(String(val))
          }
          
          return {
            deployer: getValue('deployer') as `0x${string}`,
            somniaToken: getValue('somniaToken') as `0x${string}`,
            name: getValue('name') as string,
            symbol: getValue('symbol') as string,
            totalSupply: toBigInt(getValue('totalSupply')),
            initialLiquidity: toBigInt(getValue('initialLiquidity')),
            launchTimestamp: toBigInt(getValue('launchTimestamp')),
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
    }).filter((r): r is LaunchRecord => r !== null)
    
    return result
  } catch (error) {
    console.error('❌ Error fetching launch records from Streams:', error)
    if (error instanceof Error) {
      console.error('Error details:', error.message, error.stack)
    }
    return []
  }
}

/**
 * Get all chain deployments for a specific token
 */
export async function getChainDeployments(somniaToken: string): Promise<ChainDeployment[]> {
  if (!PLATFORM_PUBLISHER) {
    console.warn('Platform publisher address not configured')
    return []
  }

  try {
    const sdk = createStreamsSDK()
    
    const schemaIdResult = await sdk.streams.computeSchemaId(CHAIN_DEPLOYMENT_SCHEMA)
    if (!schemaIdResult || typeof schemaIdResult !== 'string') {
      console.error('Failed to compute chain deployment schema ID:', schemaIdResult)
      return []
    }
    
    const schemaId = schemaIdResult as `0x${string}`

    const data = await sdk.streams.getAllPublisherDataForSchema(
      schemaId,
      PLATFORM_PUBLISHER
    )

    if (!data || !Array.isArray(data)) {
      return []
    }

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
            
            return {
              somniaToken: getValue('somniaToken') as string,
              chainId: getValue('chainId') as string,
              chainTokenAddress: getValue('chainTokenAddress') as string,
            }
          } else {
            // Flat array format (legacy)
            return {
              somniaToken: record[0] as string,
              chainId: record[1] as string,
              chainTokenAddress: record[2] as string,
            }
          }
        }
        return null
      })
      .filter((r): r is ChainDeployment => r !== null && r.somniaToken.toLowerCase() === somniaToken.toLowerCase())
  } catch (error) {
    console.error('Error fetching chain deployments from Streams:', error)
    return []
  }
}

/**
 * Get token address for a specific chain
 */
/**
 * Normalize chainId for comparison (handles both padded bytes32 and raw chainId formats)
 */
function normalizeChainId(chainId: string): string {
  // Remove 0x prefix
  const hex = chainId.startsWith('0x') ? chainId.slice(2) : chainId
  // Remove leading zeros and add 0x back
  const trimmed = hex.replace(/^0+/, '') || '0'
  return `0x${trimmed}`.toLowerCase()
}

export async function getTokenAddressForChain(
  somniaToken: string,
  chainId: string
): Promise<string | null> {
  const deployments = await getChainDeployments(somniaToken)
  const normalizedTarget = normalizeChainId(chainId)
  const deployment = deployments.find(d => normalizeChainId(d.chainId) === normalizedTarget)
  return deployment?.chainTokenAddress || null
}

/**
 * Get launch record with all chain deployments
 */
export interface LaunchRecordWithChains extends LaunchRecord {
  chainDeployments: ChainDeployment[]
}

export async function getLaunchWithChains(somniaToken: string): Promise<LaunchRecordWithChains | null> {
  const launches = await getAllLaunchRecords()
  const launch = launches.find(l => l.somniaToken.toLowerCase() === somniaToken.toLowerCase())
  
  if (!launch) {
    return null
  }

  const chainDeployments = await getChainDeployments(somniaToken)
  
  return {
    ...launch,
    chainDeployments,
  }
}
