# 🔭 MarketScout — Aomi Prediction Market Scout

Ask the market anything. MarketScout discovers Polymarket prediction markets
from plain language, ranks them, explains the odds, and simulates a position
before your wallet ever signs. Built for the Aomi Build Christmas Challenge.

## Live demo

https://hushluxe.github.io/market-scout/ (Vercel deployment planned)

## Run locally

```bash
npm install
npm run dev
```

## How it works

1. Type a topic or tap an example prompt.
2. MarketScout searches Polymarket's Gamma API and ranks active markets by
   relevance, 24h volume and liquidity.
3. Tap **Yes** or **No** on a market card to preview a position.
4. Review the simulation: cost, shares, payout, profit, liquidity/spread checks.
5. Connect your wallet to confirm — non-custodial, always.

## Project structure

```
market-scout/
├── src/                        # React + TypeScript frontend
│   ├── lib/polymarket.ts       # discovery, ranking, simulation
│   └── components/             # MarketCard, OrderPreview
├── AGENT.md                    # agent behaviour and safety rules
├── mcp-server/                 # MCP tools over stdio
└── packages/market-scout/      # Aomi package (Rust, SDK 8)
```

## Aomi

```bash
npm install -g @aomi-labs/cli@2.0.1
export AOMI_BUILD_URL=https://staging.aomi.build
aomi build test
aomi build publish --promote
```

## MCP

```bash
node mcp-server/index.cjs
```

Tools: `search_markets`, `simulate_position`.

## Disclaimer

Live market data from Polymarket. Not financial advice. Prediction markets
carry risk; only trade what you can afford to lose.
