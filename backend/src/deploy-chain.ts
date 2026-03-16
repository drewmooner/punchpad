/**
 * Deploy an existing Somnia token to a new chain
 * This function can be called manually or via API to add chains to existing tokens
 */

import { config, CHAIN_IDS } from './config'
import { publishChainDeployment, getAllLaunchRecords } from './streams'
import { deployTokenOnBase } from './deploy'

export interface DeployToChainParams {
  somniaToken: `0x${string}`
  chainName: 'base' | 'bsc' // Add more chains as needed
}

/**
 * Deploy existing token to a new chain
 */
export async function deployTokenToChain(params: DeployToChainParams): Promise<`0x${string}`> {
  const { somniaToken, chainName } = params

  // Get token info from Data Streams
  const launches = await getAllLaunchRecords()
  const launch = launches.find(l => l.somniaToken.toLowerCase() === somniaToken.toLowerCase())

  if (!launch) {
    throw new Error(`Token ${somniaToken} not found in launch records`)
  }

  // Check if already deployed to this chain
  const { getTokenAddressForChain } = await import('./streams')
  const existingDeployment = await getTokenAddressForChain(somniaToken, getChainId(chainName))
  if (existingDeployment) {
    throw new Error(`Token already deployed to ${chainName} at ${existingDeployment}`)
  }

  let chainTokenAddress: `0x${string}`

  // Deploy based on chain
  if (chainName === 'base') {
    chainTokenAddress = await deployTokenOnBase({
      name: launch.name,
      symbol: launch.symbol,
      somniaTokenAddress: somniaToken,
    })
  } else if (chainName === 'bsc') {
    // TODO: Implement BSC deployment
    throw new Error('BSC deployment not yet implemented')
  } else {
    throw new Error(`Unsupported chain: ${chainName}`)
  }

  // Publish chain deployment record
  await publishChainDeployment({
    somniaToken,
    chainId: getChainId(chainName),
    chainTokenAddress,
  })

  console.log(`Deployed ${launch.name} to ${chainName}: ${chainTokenAddress}`)
  return chainTokenAddress
}

function getChainId(chainName: string): `0x${string}` {
  switch (chainName.toLowerCase()) {
    case 'base':
      return CHAIN_IDS.BASE
    case 'bsc':
      return CHAIN_IDS.BSC
    case 'bsc_testnet':
      return CHAIN_IDS.BSC_TESTNET
    default:
      throw new Error(`Unknown chain: ${chainName}`)
  }
}
