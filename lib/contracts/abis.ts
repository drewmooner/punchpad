// Contract ABIs - Replace with actual ABIs once contracts are deployed

export const WSOMI_ABI = [
  {
    name: 'approve',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    name: 'allowance',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'deposit',
    type: 'function',
    stateMutability: 'payable',
    inputs: [],
    outputs: [],
  },
  {
    name: 'withdraw',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
  },
] as const

export const PUNCHPAD_FACTORY_ABI = [
  {
    name: 'launch',
    type: 'function',
    stateMutability: 'payable',
    inputs: [
      { name: 'name', type: 'string' },
      { name: 'symbol', type: 'string' },
      { name: 'supply', type: 'uint256' },
      { name: 'liquidityAmount', type: 'uint256' },
      { name: 'deployerAllocationPercent', type: 'uint256' },
      { name: 'destinationChains', type: 'address[]' },
    ],
    outputs: [{ name: 'tokenAddress', type: 'address' }],
  },
  {
    name: 'buy',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'tokenAddress', type: 'address' },
      { name: 'wsomiAmount', type: 'uint256' },
    ],
    outputs: [{ name: 'tokensBought', type: 'uint256' }],
  },
  {
    name: 'sell',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'tokenAddress', type: 'address' },
      { name: 'tokenAmount', type: 'uint256' },
    ],
    outputs: [{ name: 'wsomiReceived', type: 'uint256' }],
  },
  {
    name: 'tokenInfo',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'tokenAddress', type: 'address' }],
    outputs: [
      { name: 'exists', type: 'bool' },
      { name: 'migrated', type: 'bool' },
      { name: 'tokensSold', type: 'uint256' },
      { name: 'virtualWSOMI', type: 'uint256' },
      { name: 'virtualTokens', type: 'uint256' },
      { name: 'pair', type: 'address' },
    ],
  },
  {
    name: 'getTokensOut',
    type: 'function',
    stateMutability: 'pure',
    inputs: [
      { name: 'wsomiIn', type: 'uint256' },
      { name: 'virtualWSOMI', type: 'uint256' },
      { name: 'virtualTokens', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'getWSOMIOut',
    type: 'function',
    stateMutability: 'pure',
    inputs: [
      { name: 'tokensIn', type: 'uint256' },
      { name: 'virtualWSOMI', type: 'uint256' },
      { name: 'virtualTokens', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'lockForTunnel',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'tokenAddress', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'destinationChain', type: 'address' },
      { name: 'recipient', type: 'address' },
    ],
    outputs: [],
  },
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
    name: 'TokensBought',
    type: 'event',
    inputs: [
      { name: 'tokenAddress', type: 'address', indexed: true },
      { name: 'buyer', type: 'address', indexed: true },
      { name: 'tokensBought', type: 'uint256', indexed: false },
      { name: 'wsomiPaid', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'TokensSold',
    type: 'event',
    inputs: [
      { name: 'tokenAddress', type: 'address', indexed: true },
      { name: 'seller', type: 'address', indexed: true },
      { name: 'tokensSold', type: 'uint256', indexed: false },
      { name: 'wsomiReceived', type: 'uint256', indexed: false },
    ],
  },
  {
    name: 'BondingCurveMigrated',
    type: 'event',
    inputs: [
      { name: 'tokenAddress', type: 'address', indexed: true },
      { name: 'pair', type: 'address', indexed: true },
      { name: 'tokensAdded', type: 'uint256', indexed: false },
      { name: 'wsomiAdded', type: 'uint256', indexed: false },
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
  {
    name: 'TokensUnlocked',
    type: 'event',
    inputs: [
      { name: 'tokenAddress', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'recipient', type: 'address', indexed: true },
    ],
  },
] as const

export const BASE_TUNNEL_ABI = [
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
    name: 'burn',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'baseToken', type: 'address' },
      { name: 'destinationChain', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'recipient', type: 'address' },
    ],
    outputs: [],
  },
  {
    name: 'somniaToBaseToken',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'somniaToken', type: 'address' }],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'baseToSomniaToken',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'baseToken', type: 'address' }],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    name: 'TokensBurned',
    type: 'event',
    inputs: [
      { name: 'somniaTokenAddress', type: 'address', indexed: true },
      { name: 'baseToken', type: 'address', indexed: true },
      { name: 'destinationChain', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'sender', type: 'address', indexed: true },
      { name: 'recipient', type: 'address', indexed: true },
    ],
  },
] as const

export const PUNCHPAD_TUNNEL_ABI = BASE_TUNNEL_ABI // For backward compatibility

export const ERC20_ABI = [
  {
    name: 'approve',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    name: 'allowance',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    name: 'transfer',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const
