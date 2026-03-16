'use client'

import { createConfig, http } from 'wagmi'
import { getDefaultWallets } from '@rainbow-me/rainbowkit'
import { supportedChains } from './chains'

const { connectors } = getDefaultWallets({
  appName: 'Punchpad',
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || 'YOUR_PROJECT_ID',
})

export const wagmiConfig = createConfig({
  chains: supportedChains,
  connectors,
  transports: {
    [supportedChains[0].id]: http(),
    [supportedChains[1].id]: http(),
  },
  ssr: true,
})
