# Punchpad Backend Worker

## Quick Start

```bash
cd backend
npm install
cp .env.example .env
# Edit .env with your keys and addresses
npm run dev
```

## Architecture

### Event Flow

**Launch Flow:**
1. User calls `PunchpadFactory.launch()` on Somnia
2. `TokenLaunched` event fires
3. Worker's Reactivity subscription catches it instantly
4. Worker deploys `PunchpadToken` + `PunchpadTunnel` on Base
5. Worker mints creator allocation
6. Worker publishes to Data Streams
7. Worker upserts to Supabase
8. Worker subscribes to `TokensLocked` for this token

**Somnia → Base Tunnel:**
1. User calls `factory.lockForTunnel()` on Somnia
2. `TokensLocked` event fires
3. Worker's Reactivity subscription catches it
4. Worker calls `tunnel.mint()` on Base
5. User receives tokens on Base

**Base → Somnia Tunnel:**
1. User calls `tunnel.burn()` on Base
2. `TokensBurned` event fires
3. Worker's Base WebSocket catches it
4. Worker calls `factory.unlockFromTunnel()` on Somnia
5. User receives tokens back on Somnia

## Configuration

Required environment variables:
- `RELAYER_PRIVATE_KEY` - For minting/unlocking operations
- `PLATFORM_PRIVATE_KEY` - For Data Streams publishing
- Contract addresses after deployment
- Supabase credentials

## File Structure

```
backend/
├── src/
│   ├── index.ts          # Main worker entry point
│   ├── config.ts         # Configuration
│   ├── clients.ts        # Viem/Reactivity/Streams clients
│   ├── deploy.ts         # Token deployment logic
│   ├── streams.ts        # Data Streams operations
│   └── supabase.ts       # Supabase operations
├── package.json
└── tsconfig.json
```

## TODO

- [ ] Add contract bytecode to `deploy.ts`
- [ ] Implement tunnel.mint() call
- [ ] Implement factory.unlockFromTunnel() call
- [ ] Add error handling and retries
- [ ] Add health checks
- [ ] Add monitoring/logging
- [ ] Store tunnel addresses in Supabase
- [ ] Handle reorgs and missed events
