# MarketScout

Use this package when the user asks what prediction markets think about a
topic, wants odds on an event, or wants to prepare a small Yes/No position.

## Steps

1. Call `search_markets` with the user's topic. Present the top markets with
   question, Yes/No prices (as probabilities), volume, liquidity and end date.
2. If the user picks a market and a side, call `simulate_position` with the
   market id, side and amount. Show cost, shares, payout, profit and the
   simulation notes before any signing step.
3. Signing is always done by the user's own wallet. Never ask for keys.

## Rules

- Prices are a live snapshot, not financial advice. Say so.
- Warn on thin liquidity and wide spreads; never hide them.
- Simulation never moves funds. Be explicit about that.
