# Punchpad Backend Worker

Long-running Node.js/TypeScript worker that handles cross-chain token deployment and relay operations.

## Features

- **Reactivity Subscriptions**: Listens to `TokenLaunched` and `TokensLocked` events on Somnia
- **Base WebSocket**: Listens to `TokensBurned` events on Base
- **Auto-Deployment**: Deploys tokens and tunnels on Base when launched on Somnia
- **Data Streams**: Publishes and reads launch records from Somnia Data Streams

## Setup

1. Install dependencies:
```bash
npm install
```

2. Copy `.env.example` to `.env` and fill in:
- `RELAYER_PRIVATE_KEY` - Private key for relayer wallet (mints/unlocks tokens)
- `PLATFORM_PRIVATE_KEY` - Private key for platform wallet (publishes to Streams)
- Contract addresses after deployment

3. Run worker:
```bash
npm run dev  # Development with watch
npm start    # Production
```

## Architecture

### On Boot
1. Reads all launch records from Data Streams
2. Rehydrates subscriptions for all past launches
3. Subscribes to new `TokenLaunched` events

### On TokenLaunched (Somnia)
1. Deploys `PunchpadToken` on Base
2. Deploys `PunchpadTunnel` on Base
3. Sets tunnel as owner of token
4. Mints creator allocation to creator
5. Publishes launch record to Data Streams
6. Upserts to Supabase
7. Subscribes to `TokensLocked` for this token

### On TokensLocked (Somnia)
1. Reads event data (token, amount, recipient)
2. Calls `tunnel.mint(amount, recipient)` on Base
3. User receives tokens on Base

### On TokensBurned (Base)
1. Reads event data (somniaToken, amount, sender)
2. Calls `factory.unlockFromTunnel(token, amount, sender)` on Somnia
3. User receives tokens back on Somnia

## Environment Variables

See `.env.example` for all required variables.

## Notes

- Contract bytecode needs to be added to `deploy.ts` after compilation
- Tunnel address lookup needs to be implemented
- Error handling and retry logic should be added for production
- Consider adding health checks and monitoring
