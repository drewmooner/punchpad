# Punchpad Complete Setup Guide

## ✅ What's Been Created

### Smart Contracts (`/contracts`)
- ✅ **WSOMI.sol** - WETH-style wrap contract
- ✅ **PunchpadToken.sol** - ERC-20 mintable/burnable token
- ✅ **PunchpadFactory.sol** - Factory for launches and tunnel operations
- ✅ **PunchpadTunnel.sol** - Cross-chain tunnel contract
- ✅ **Interfaces** - Uniswap V2 Factory and Router interfaces
- ✅ **Deploy Script** - Foundry deployment script

### Backend Worker (`/backend`)
- ✅ **TypeScript Worker** - Long-running Node.js process
- ✅ **Reactivity Integration** - Subscribes to Somnia events
- ✅ **Base WebSocket** - Subscribes to Base events
- ✅ **Token Deployment** - Auto-deploys tokens on Base
- ✅ **Data Streams** - Publishes launch records
- ✅ **Supabase Integration** - Updates database

### Frontend (`/app`)
- ✅ **Dashboard** - Live launch feed
- ✅ **Launch Page** - Token launchpad
- ✅ **Swap Page** - Cross-chain swap interface
- ✅ **Token Detail** - Token information page
- ✅ **Wallet Integration** - Wagmi + RainbowKit

## 🚀 Deployment Steps

### 1. Deploy Smart Contracts

```bash
cd contracts

# Install dependencies
forge install OpenZeppelin/openzeppelin-contracts

# Set environment variables
export PRIVATE_KEY=your_private_key
export V2_FACTORY_ADDRESS=0x...  # Or deploy V2 contracts first
export V2_ROUTER_ADDRESS=0x...
export PROTOCOL_WALLET=0x...

# Deploy to Somnia Testnet
forge script scripts/Deploy.s.sol \
  --rpc-url https://api.infra.testnet.somnia.network \
  --gas-estimate-multiplier 200 \
  --broadcast
```

**Deployment Order:**
1. Deploy WSOMI
2. Deploy V2 Factory + Router (or use existing)
3. Deploy PunchpadFactory

### 2. Set Up Backend Worker

```bash
cd backend

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with:
# - RELAYER_PRIVATE_KEY (wallet for minting/unlocking)
# - PLATFORM_PRIVATE_KEY (wallet for Data Streams)
# - Contract addresses from step 1

# Run worker
npm run dev
```

### 3. Set Up Frontend

```bash
# Install dependencies (if not already done)
npm install

# Create .env.local
cp .env.example .env.local

# Edit .env.local with:
# - NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
# - NEXT_PUBLIC_PLATFORM_PUBLISHER_ADDRESS (platform wallet address)
# - Contract addresses

# Update lib/contracts/addresses.ts with deployed addresses

# Run frontend
npm run dev
```

## 📋 Configuration Checklist

### Contracts
- [ ] Deploy WSOMI
- [ ] Deploy/configure V2 Factory + Router
- [ ] Deploy PunchpadFactory
- [ ] Update addresses in `lib/contracts/addresses.ts`
- [ ] Update addresses in `backend/.env`

### Backend
- [ ] Set `RELAYER_PRIVATE_KEY`
- [ ] Set `PLATFORM_PRIVATE_KEY`
- [ ] Add contract addresses
- [ ] Fund relayer wallet with STT (for gas)
- [ ] Fund platform wallet with STT (for Data Streams)

### Frontend
- [ ] Set WalletConnect Project ID
- [ ] Set Platform Publisher Address
- [ ] Update contract addresses
- [ ] Test wallet connection

### Data Streams
- [ ] Register launch schema (happens automatically on first publish)
- [ ] Verify platform wallet has permission to publish
- [ ] Fund platform wallet with STT for publishing

## 🔧 Next Steps

1. **Compile Contracts**: Add contract bytecode to `backend/src/deploy.ts`
2. **Implement Tunnel Calls**: Complete `tunnel.mint()` and `factory.unlockFromTunnel()` calls
3. **Add Error Handling**: Implement retries and error recovery
4. **Add Monitoring**: Set up logging and health checks
5. **Test End-to-End**: Launch a token and verify cross-chain flow

## 📚 Documentation

- `CONTRACTS.md` - Smart contract details
- `BACKEND.md` - Backend worker architecture
- `IMPLEMENTATION.md` - Frontend implementation details
- `README.md` - Project overview

## 🐛 Known Issues

1. Contract bytecode needs to be added to `backend/src/deploy.ts` after compilation
2. Tunnel address storage needs to be implemented
3. Some TODO comments in code need implementation
4. Error handling and retries should be added for production

## 💡 Tips

- Use Foundry's `forge build` to compile contracts and get bytecode
- Test contracts locally with `forge test` before deploying
- Use `forge verify-contract` to verify contracts on explorer
- Monitor backend logs for event processing
- Query Data Streams directly to verify launch records
