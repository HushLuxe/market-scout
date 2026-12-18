#!/usr/bin/env node
// MarketScout MCP server (stdio JSON-RPC, no dependencies).
// Tools: search_markets, simulate_position.
const readline = require("readline");
const GAMMA = "https://gamma-api.polymarket.com";

function parseArray(v) {
  if (Array.isArray(v)) return v.map(String);
  try { return JSON.parse(v); } catch { return []; }
}

function toMarket(raw) {
  if (!raw || raw.closed || raw.active === false) return null;
  const outcomes = parseArray(raw.outcomes);
  const prices = parseArray(raw.outcomePrices).map(Number);
  if (!raw.question || outcomes.length < 2) return null;
  return {
    id: String(raw.id), question: raw.question, slug: raw.slug,
    outcomes, prices,
    volume: Number(raw.volumeNum ?? raw.volume ?? 0),
    volume_24hr: Number(raw.volume24hr ?? 0),
    liquidity: Number(raw.liquidityNum ?? raw.liquidity ?? 0),
    end_date: raw.endDate,
  };
}

async function searchMarkets({ query, limit = 5 }) {
  const clean = String(query || "").replace(/show( me)?|active markets?|markets? about|find|search( for)?/gi, "").trim();
  let markets = [];
  if (clean) {
    const res = await fetch(`${GAMMA}/public-search?q=${encodeURIComponent(clean)}&limit_per_type=10&events_status=active`);
    if (res.ok) {
      const data = await res.json();
      markets = (data.events ?? []).flatMap((e) => e.markets ?? []).map(toMarket).filter(Boolean);
    }
  }
  if (!markets.length) {
    const res = await fetch(`${GAMMA}/markets?active=true&closed=false&limit=30&order=volume24hr&ascending=false`);
    markets = (await res.json()).map(toMarket).filter(Boolean);
  }
  const seen = new Set();
  return markets
    .filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
    .sort((a, b) => b.volume_24hr - a.volume_24hr)
    .slice(0, limit);
}

async function simulatePosition({ market_id, side = "Yes", amount_usd = 25 }) {
  const res = await fetch(`${GAMMA}/markets/${market_id}`);
  if (!res.ok) throw new Error(`Market ${market_id} not found`);
  const market = toMarket(await res.json());
  if (!market) throw new Error("Market is not active");
  const sideIndex = market.outcomes.findIndex((o) => o.toLowerCase() === String(side).toLowerCase());
  if (sideIndex < 0) throw new Error(`Side must be one of: ${market.outcomes.join(", ")}`);
  const price = market.prices[sideIndex];
  const shares = price > 0 ? amount_usd / price : 0;
  return {
    market: market.question, side: market.outcomes[sideIndex], price,
    implied_probability_pct: Number((price * 100).toFixed(1)),
    amount_usd, shares: Number(shares.toFixed(2)),
    potential_payout_usd: Number(shares.toFixed(2)),
    potential_profit_usd: Number((shares - amount_usd).toFixed(2)),
    liquidity: market.liquidity,
    simulation: {
      ok: amount_usd > 0 && price > 0,
      notes: [
        market.liquidity < amount_usd * 20
          ? "Liquidity is thin relative to this size; expect slippage."
          : "Liquidity comfortably covers this order size.",
        "Simulated against live Polymarket prices — no funds moved.",
      ],
    },
  };
}

const TOOLS = [
  { name: "search_markets",
    description: "Search active Polymarket prediction markets by topic, ranked by volume.",
    inputSchema: { type: "object", properties: {
      query: { type: "string" }, limit: { type: "number", default: 5 } }, required: ["query"] } },
  { name: "simulate_position",
    description: "Simulate a Yes/No position on a Polymarket market. Never places an order.",
    inputSchema: { type: "object", properties: {
      market_id: { type: "string" }, side: { type: "string", default: "Yes" },
      amount_usd: { type: "number", default: 25 } }, required: ["market_id"] } },
];

const send = (obj) => process.stdout.write(JSON.stringify(obj) + "\n");
readline.createInterface({ input: process.stdin }).on("line", async (line) => {
  if (!line.trim()) return;
  let msg; try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  try {
    if (method === "initialize") {
      send({ jsonrpc: "2.0", id, result: { protocolVersion: params?.protocolVersion || "2024-11-05",
        capabilities: { tools: {} }, serverInfo: { name: "market-scout", version: "1.0.0" } } });
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    } else if (method === "tools/call") {
      const { name, arguments: args } = params;
      const result = name === "search_markets" ? await searchMarkets(args || {})
        : name === "simulate_position" ? await simulatePosition(args || {})
        : (() => { throw new Error(`Unknown tool: ${name}`); })();
      send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] } });
    } else if (method === "ping") {
      send({ jsonrpc: "2.0", id, result: {} });
    } else if (id !== undefined) {
      send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Error: ${err.message}` }], isError: true } });
  }
});
