# Punchpad Smart Contracts

## Contracts Overview

### WSOMI (`WSOMI.sol`)
WETH-style wrap contract for Somnia testnet. STT wraps to WSOMI.

**Functions:**
- `deposit()` - Wrap STT to WSOMI
- `withdraw(amount)` - Unwrap WSOMI to STT

### PunchpadToken (`PunchpadToken.sol`)
Simple mintable/burnable ERC-20 token deployed per launch.

**Functions:**
- `mint(to, amount)` - Owner only, mint tokens
- `burn(amount)` - Public, burn own tokens
- `burnFrom(from, amount)` - Owner only, burn from account

### PunchpadFactory (`PunchpadFactory.sol`)
Factory contract on Somnia that handles token launches and tunnel operations.

**Functions:**
- `launch(name, symbol, supply, liquidityAmount, creatorFeePercent)` - Launch new token
- `lockForTunnel(tokenAddress, amount, recipient)` - Lock tokens for Base tunnel
- `unlockFromTunnel(tokenAddress, amount, recipient)` - Relayer only, unlock from Base
- `setRelayer(tokenAddress, relayer)` - Owner only, set relayer
- `setProtocolWallet(wallet)` - Owner only, update protocol wallet

**Events:**
- `TokenLaunched(tokenAddress, deployer, name, symbol)`
- `TokensLocked(tokenAddress, amount, recipient)`
- `TokensUnlocked(tokenAddress, amount, recipient)`

### PunchpadTunnel (`PunchpadTunnel.sol`)
Tunnel contract on Base, one per token.

**Functions:**
- `mint(amount, recipient)` - Relayer only, mint after Somnia lock
- `burn(amount)` - Public, burn to go back to Somnia

**Events:**
- `TokensBurned(somniaTokenAddress, amount, sender)`

## Deployment Order

1. Deploy WSOMI
2. Deploy V2 Factory + Router (or use existing)
3. Deploy PunchpadFactory with WSOMI and V2 addresses
4. Backend deploys PunchpadToken + PunchpadTunnel per launch

## Deployment Scripts

Use Foundry scripts in `contracts/scripts/`:

```bash
# Set environment variables
export PRIVATE_KEY=your_private_key
export V2_FACTORY_ADDRESS=0x...
export V2_ROUTER_ADDRESS=0x...
export PROTOCOL_WALLET=0x...

# Deploy
forge script scripts/Deploy.s.sol \
  --rpc-url https://api.infra.testnet.somnia.network \
  --gas-estimate-multiplier 200 \
  --broadcast
```

## Dependencies

Contracts use OpenZeppelin:
- `@openzeppelin/contracts/token/ERC20/ERC20.sol`
- `@openzeppelin/contracts/access/Ownable.sol`
- `@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol`

Install with:
```bash
forge install OpenZeppelin/openzeppelin-contracts
```

## Notes

- Launch fee is 1 STT (hardcoded constant)
- Creator gets 10% allocation (hardcoded)
- Rest goes to liquidity pool
- Factory must be owner of tokens for liquidity operations
- Tunnel must be owner of Base tokens for minting
