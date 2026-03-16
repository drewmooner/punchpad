/**
 * Normalize chain ID (handles bytes32 padding)
 */
function normalizeChainId(chainId: string): string {
  // Remove 0x prefix
  const hex = chainId.toLowerCase().startsWith('0x') ? chainId.slice(2).toLowerCase() : chainId.toLowerCase()
  // Remove leading zeros
  const trimmed = hex.replace(/^0+/, '') || '0'
  return `0x${trimmed}`
}

/**
 * Get human-readable chain name from chain ID (hex string)
 */
export function getChainName(chainId: string): string {
  // Normalize chainId for comparison (handles bytes32 padding)
  const normalized = normalizeChainId(chainId)
  const normalizedNoPrefix = normalized.replace('0x', '').toLowerCase()
  
  // Convert hex to decimal for comparison
  const decimalId = parseInt(normalizedNoPrefix || '0', 16)
  
  // Map known chain IDs
  if (decimalId === 50312 || normalized === '0xc4a8' || normalized === '0x0c4a8') {
    return 'Somnia'
  }
  if (decimalId === 84532 || normalized === '0x14a34') {
    return 'Base'
  }
  if (decimalId === 56 || normalized === '0x38') {
    return 'BSC'
  }
  if (decimalId === 1 || normalized === '0x1') {
    return 'Ethereum'
  }
  
  // If we can't identify it, return a shortened version
  return `Chain ${normalized.slice(0, 8)}`
}

/**
 * Get explorer URL for a chain and address
 */
export function getExplorerUrl(chainId: string, address: string): string | null {
  const normalized = normalizeChainId(chainId)
  const normalizedNoPrefix = normalized.replace('0x', '').toLowerCase()
  const decimalId = parseInt(normalizedNoPrefix || '0', 16)
  
  if (decimalId === 50312 || normalized === '0xc4a8' || normalized === '0x0c4a8') {
    return `https://shannon-explorer.somnia.network/address/${address}`
  }
  if (decimalId === 84532 || normalized === '0x14a34') {
    return `https://sepolia.basescan.org/address/${address}`
  }
  
  return null
}
