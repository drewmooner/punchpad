# Token Deployment Flow

## When You Launch a Token

1. **You call** `SomniaFactory.launch()` on **Somnia**
   - Token gets deployed on **Somnia** ✅
   - Event `TokenLaunched` fires

2. **Backend automatically** (listens to event):
   - Deploys token on **Base** (via `AUTO_DEPLOY_CHAINS` config)
   - Publishes to Data Streams

**Result**: Token exists on **Somnia + Base**

---

## To Add Another Chain Later (e.g., BSC)

**Currently**: ❌ No function exists yet!

**What we need**: Backend API endpoint or admin function:
- Input: `somniaToken` address + `chainName` (e.g., "bsc")
- Deploys token on that chain
- Publishes chain deployment record

**Example**:
```typescript
POST /api/deploy-chain
{
  "somniaToken": "0x...",
  "chain": "bsc"
}
```

This will be implemented next.
