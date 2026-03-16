# Punchpad

A decentralized token launchpad built on Somnia with bonding curve mechanics and cross-chain token tunneling capabilities.

## Overview

Punchpad enables users to launch tokens on Somnia with an initial bonding curve phase, where tokens are sold through a constant product formula. Once the bonding curve completes (1,000,000 tokens sold), tokens automatically migrate to a DEX for traditional trading. The platform also supports cross-chain token transfers between Somnia and Base (with support for additional chains planned).

## Features

- **Token Launches**: Launch tokens with customizable supply (minimum 10 million), initial liquidity, and deployer allocation
- **Bonding Curve**: Automatic pricing mechanism during the initial phase (up to 1,000,000 tokens)
- **Cross-Chain Tunneling**: Transfer tokens between Somnia and Base chains seamlessly
- **Real-Time Updates**: Live progress tracking using Somnia Reactivity
- **Multi-Chain Support**: View and interact with tokens deployed across multiple chains

## Where Reactivity is Used

Punchpad leverages **Somnia Reactivity** in two key areas:

### Frontend: Real-Time Bonding Progress

On token detail pages, the application subscribes to `TokensBought` events for the specific token being viewed. This enables the bonding progress bar to update automatically in real-time as tokens are purchased by any user, without requiring page refresh. The subscription filters events by token address and refreshes the UI state whenever a purchase occurs.

### Backend: Cross-Chain Event Processing

The backend worker uses Reactivity subscriptions to monitor blockchain events and trigger cross-chain operations:
- **Token Launches**: Subscribes to `TokenLaunched` events to automatically deploy tokens to destination chains
- **Somnia → Base Transfers**: Subscribes to `TokensLocked` events on Somnia to mint tokens on Base
- **Base → Somnia Transfers**: Subscribes to `TokensBurned` events on Base to unlock tokens on Somnia

This event-driven architecture ensures immediate processing of cross-chain operations without polling.

## How It Works

### Token Launch Process

1. Users launch tokens by providing name, symbol, total supply (minimum 10 million), and initial WSOMI liquidity
2. Tokens enter a bonding curve phase where pricing follows a constant product formula
3. Users can buy tokens during the bonding phase, with real-time progress updates
4. Once 1,000,000 tokens are sold, the bonding curve automatically migrates to a DEX
5. Launch records are published to Somnia Data Streams for decentralized storage

### Cross-Chain Token Transfers

1. Users lock tokens on Somnia to transfer to Base
2. Backend worker detects the lock event via Reactivity and mints equivalent tokens on Base
3. Users can burn tokens on Base to transfer back to Somnia
4. Backend worker detects the burn event and unlocks tokens on Somnia
5. Chain deployment mappings are stored in Data Streams for address resolution

## Somnia Data Streams

Punchpad uses **Somnia Data Streams** for decentralized data storage and retrieval:

### Launch Records

When tokens are launched, the backend publishes structured launch records to Data Streams containing:
- Token metadata (name, symbol, deployer address)
- Launch parameters (total supply, initial liquidity, timestamp)
- Token addresses on Somnia

### Chain Deployments

As tokens are deployed to additional chains, deployment records are published mapping:
- Somnia token address → Chain ID → Token address on that chain

This enables the frontend to dynamically discover and display token addresses across all supported chains without hardcoding addresses.

### Data Querying

The dashboard queries Data Streams to fetch all launch records and display available tokens. Token detail pages query both launch records and chain deployments to show complete multi-chain information. This decentralized approach ensures data availability and eliminates reliance on centralized databases.

## Key Components

### Bonding Curve

Uses a constant product formula where the product of virtual WSOMI and virtual tokens remains constant. As users buy tokens, the price increases automatically. The bonding curve starts with 1 WSOMI + initial liquidity and 1,000,000 tokens available. Real-time progress is tracked via Reactivity subscriptions to `TokensBought` events.

### Cross-Chain Tunneling

Enables seamless token transfers between chains through a lock-and-mint mechanism. Tokens locked on Somnia trigger automatic minting on Base via Reactivity event detection. The reverse process burns tokens on Base and unlocks them on Somnia. All operations are event-driven and processed automatically by the backend worker.
