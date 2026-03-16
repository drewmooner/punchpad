#!/usr/bin/env tsx
/**
 * Initialize Data Streams Schemas
 * 
 * This script registers the required schemas for Punchpad on Somnia Data Streams.
 * Run this once before starting the worker, or whenever schemas need to be updated.
 * 
 * Usage: npm run init-schemas
 * or: tsx scripts/init-schemas.ts
 */

import 'dotenv/config'
import { SDK, zeroBytes32 } from '@somnia-chain/streams'
import { createPublicClient, createWalletClient, http, defineChain } from 'viem'
import { waitForTransactionReceipt } from 'viem/actions'
import { privateKeyToAccount } from 'viem/accounts'
import { config } from '../src/config'

// Define schemas
const LAUNCH_SCHEMA = 'address deployer, address somniaToken, string name, string symbol, uint256 totalSupply, uint256 initialLiquidity, uint64 launchTimestamp'
const LAUNCH_SCHEMA_NAME = 'punchpad-launch-v2'

const CHAIN_DEPLOYMENT_SCHEMA = 'address somniaToken, bytes32 chainId, address chainTokenAddress'
const CHAIN_DEPLOYMENT_SCHEMA_NAME = 'punchpad-chain-deployment-v2' // Versioned name to avoid NameAlreadyUsed

async function main() {
  console.log('Initializing Punchpad Data Streams Schemas...\n')

  // Setup clients - use the same chain definition as the main clients
  // Import the chain definition directly to avoid type issues
  const { defineChain } = await import('viem')
  const somniaChain = defineChain({
    id: 50312,
    name: 'Somnia Testnet',
    nativeCurrency: { name: 'STT', symbol: 'STT', decimals: 18 },
    rpcUrls: {
      default: {
        http: [config.somnia.rpcUrl],
        webSocket: [config.somnia.wsUrl],
      },
    },
  })

  const publicClient = createPublicClient({
    chain: somniaChain,
    transport: http(config.somnia.rpcUrl),
  })

  // Helper to normalize private key (add 0x prefix if missing)
  function normalizePrivateKey(key: string): `0x${string}` {
    if (key.startsWith('0x')) {
      return key as `0x${string}`
    }
    return `0x${key}` as `0x${string}`
  }

  const account = privateKeyToAccount(normalizePrivateKey(config.keys.platform))
  const walletClient = createWalletClient({
    account,
    chain: somniaChain,
    transport: http(config.somnia.rpcUrl),
  })

  const sdk = new SDK({
    public: publicClient,
    wallet: walletClient,
  })

  // Register Launch Schema
  console.log('1. Registering Launch Schema...')
  const launchSchemaIdResult = await sdk.streams.computeSchemaId(LAUNCH_SCHEMA)
  if (!launchSchemaIdResult || launchSchemaIdResult instanceof Error || typeof launchSchemaIdResult !== 'string') {
    throw new Error('Failed to compute launch schema ID')
  }
  const launchSchemaId = launchSchemaIdResult as `0x${string}`
  console.log(`   Schema ID: ${launchSchemaId}`)

  const isLaunchRegistered = await sdk.streams.isDataSchemaRegistered(launchSchemaId)
  if (isLaunchRegistered) {
    console.log('   ✓ Launch schema already registered\n')
  } else {
    try {
      const txHashResult = await sdk.streams.registerDataSchemas([
        {
          schemaName: LAUNCH_SCHEMA_NAME,
          schema: LAUNCH_SCHEMA,
          parentSchemaId: zeroBytes32 as `0x${string}`,
        },
      ])
      
      if (txHashResult instanceof Error) {
        throw txHashResult
      }
      
      if (!txHashResult || typeof txHashResult !== 'string') {
        throw new Error('Failed to get transaction hash from registration')
      }
      
      const txHash = txHashResult as `0x${string}`
      console.log(`   Transaction: ${txHash}`)
      
      const receipt = await waitForTransactionReceipt(publicClient, { hash: txHash })
      console.log(`   ✓ Launch schema registered in block ${receipt.blockNumber}\n`)
    } catch (error: any) {
      if (error?.shortMessage?.includes('NameAlreadyUsed')) {
        console.warn(`   ⚠ Schema name "${LAUNCH_SCHEMA_NAME}" already used`)
        console.warn(`     If this is a new schema version, update LAUNCH_SCHEMA_NAME`)
        console.warn(`     Continuing anyway - schema may already be registered\n`)
      } else {
        console.error('   ✗ Failed to register launch schema:', error)
        throw error
      }
    }
  }

  // Register Chain Deployment Schema
  console.log('2. Registering Chain Deployment Schema...')
  const chainDeploymentSchemaIdResult = await sdk.streams.computeSchemaId(CHAIN_DEPLOYMENT_SCHEMA)
  if (!chainDeploymentSchemaIdResult || chainDeploymentSchemaIdResult instanceof Error || typeof chainDeploymentSchemaIdResult !== 'string') {
    throw new Error('Failed to compute chain deployment schema ID')
  }
  const chainDeploymentSchemaId = chainDeploymentSchemaIdResult as `0x${string}`
  console.log(`   Schema ID: ${chainDeploymentSchemaId}`)

  const isChainDeploymentRegistered = await sdk.streams.isDataSchemaRegistered(chainDeploymentSchemaId)
  if (isChainDeploymentRegistered) {
    console.log('   ✓ Chain deployment schema already registered\n')
  } else {
    try {
      const txHashResult = await sdk.streams.registerDataSchemas([
        {
          schemaName: CHAIN_DEPLOYMENT_SCHEMA_NAME,
          schema: CHAIN_DEPLOYMENT_SCHEMA,
          parentSchemaId: zeroBytes32 as `0x${string}`,
        },
      ])
      
      if (txHashResult instanceof Error) {
        throw txHashResult
      }
      
      if (!txHashResult || typeof txHashResult !== 'string') {
        throw new Error('Failed to get transaction hash from registration')
      }
      
      const txHash = txHashResult as `0x${string}`
      console.log(`   Transaction: ${txHash}`)
      
      const receipt = await waitForTransactionReceipt(publicClient, { hash: txHash })
      console.log(`   ✓ Chain deployment schema registered in block ${receipt.blockNumber}\n`)
    } catch (error: any) {
      if (error?.shortMessage?.includes('NameAlreadyUsed')) {
        // Check if the schema is actually already registered with the correct ID
        const isActuallyRegistered = await sdk.streams.isDataSchemaRegistered(chainDeploymentSchemaId)
        if (isActuallyRegistered) {
          console.warn(`   ⚠ Schema name "${CHAIN_DEPLOYMENT_SCHEMA_NAME}" already used`)
          console.warn(`     But schema with ID ${chainDeploymentSchemaId} is already registered`)
          console.warn(`     Continuing - schema is ready to use\n`)
        } else {
          console.error(`   ✗ Schema name "${CHAIN_DEPLOYMENT_SCHEMA_NAME}" is already used with a DIFFERENT schema`)
          console.error(`     Please update CHAIN_DEPLOYMENT_SCHEMA_NAME to a new version (e.g., "punchpad-chain-deployment-v3")`)
          throw error
        }
      } else {
        console.error('   ✗ Failed to register chain deployment schema:', error)
        throw error
      }
    }
  }

  console.log('✅ All schemas initialized successfully!')
  console.log('\nYou can now start the worker with: npm run dev')
}

main().catch((error) => {
  console.error('Fatal error:', error)
  process.exit(1)
})
