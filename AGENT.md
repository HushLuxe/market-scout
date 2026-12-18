# AGENT.md — MarketScout (Aomi Prediction Market Scout)

## What this is

MarketScout is an Aomi agent for prediction markets. It turns a plain-language
question ("markets about AI regulation") into ranked Polymarket markets,
explains the odds, and simulates a position before the user's wallet signs.
Built for the Aomi Build Christmas Challenge (Snowman / Reindeer track).

## What the user gets

1. **Discovery** — relevant active markets from a natural-language topic.
2. **Market cards** — question, Yes/No prices, volume, liquidity, end date, rules.
3. **Smart ranking** — relevance + 24h volume + liquidity.
4. **Order preview + simulation** — cost, shares, payout, profit, liquidity and
   spread checks, before any wallet prompt.
5. **Non-custodial signing** — the agent never holds funds or keys; the user
   signs in their own wallet through the Aomi transaction pipeline.

## Tools

### `search_markets`
Input: `query`, optional `limit`. Output: ranked markets with prices and stats.

### `market_details`
Input: `slug`. Output: full market summary including resolution rules.

### `simulate_position`
Input: `market_id`, `side` (Yes/No), `amount_usd`.
Output: price, shares, potential payout/profit, simulation notes.
Never places an order.

## Surfaces

- **Web app** — React + TypeScript + Vite (`src/`), dark crypto-native UI.
- **Aomi package** — `packages/market-scout/` (Rust, Aomi SDK 8).
- **MCP server** — `mcp-server/` exposes the same tools over stdio.

## Safety rules

- Read-only discovery and simulation in the agent; signing is always the user's.
- Never ask for private keys or seed phrases.
- Always show the simulation result before any signing step.
- Prices are a live snapshot, not financial advice; say so when presenting odds.
- Warn on thin liquidity and wide spreads instead of hiding them.
