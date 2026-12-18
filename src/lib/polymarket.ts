export interface Market {
  id: string;
  question: string;
  slug: string;
  outcomes: string[];
  prices: number[];
  volume: number;
  volume24hr: number;
  liquidity: number;
  endDate: string;
  description: string;
  image?: string;
  spread?: number;
  bestBid?: number;
  bestAsk?: number;
}

const GAMMA = "https://gamma-api.polymarket.com";

function parseArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try { return JSON.parse(value); } catch { return []; }
  }
  return [];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toMarket(raw: any): Market | null {
  if (!raw || raw.closed || raw.active === false) return null;
  const outcomes = parseArray(raw.outcomes);
  const prices = parseArray(raw.outcomePrices).map(Number);
  if (!raw.question || outcomes.length < 2 || prices.length < 2) return null;
  return {
    id: String(raw.id),
    question: raw.question,
    slug: raw.slug,
    outcomes,
    prices,
    volume: Number(raw.volumeNum ?? raw.volume ?? 0),
    volume24hr: Number(raw.volume24hr ?? 0),
    liquidity: Number(raw.liquidityNum ?? raw.liquidity ?? 0),
    endDate: raw.endDate,
    description: raw.description ?? "",
    image: raw.image || raw.icon,
    spread: raw.spread != null ? Number(raw.spread) : undefined,
    bestBid: raw.bestBid != null ? Number(raw.bestBid) : undefined,
    bestAsk: raw.bestAsk != null ? Number(raw.bestAsk) : undefined,
  };
}

function relevanceScore(market: Market, query: string): number {
  const STOP = new Set(["about","show","active","market","markets","what","does","think","next","find","search","with","will","the","for","and"]);
  const words = query.toLowerCase().split(/\W+/).filter((w) => (w.length > 2 || w === "ai") && !STOP.has(w));
  const text = market.question.toLowerCase();
  const hits = words.filter((w) => new RegExp(`\\b${w}\\b`).test(text)).length;
  const relevance = words.length ? hits / words.length : 0;
  // Smart ranking: relevance first, then 24h volume and liquidity.
  return relevance * 100 + Math.log10(market.volume24hr + 1) * 4 + Math.log10(market.liquidity + 1) * 2;
}

export async function searchMarkets(query: string, limit = 5): Promise<Market[]> {
  const clean = query
    .replace(/show( me)?|active markets?|markets? about|what does the market think( about)?|find|search( for)?/gi, "")
    .split(/\s+/)
    .filter((w) => !["about", "the", "a", "an", "on", "for", "me"].includes(w.toLowerCase()))
    .join(" ")
    .trim();

  let markets: Market[] = [];

  if (clean) {
    const res = await fetch(
      `${GAMMA}/public-search?q=${encodeURIComponent(clean)}&limit_per_type=10&events_status=active`,
    );
    if (res.ok) {
      const data = await res.json();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const events: any[] = data.events ?? [];
      markets = events
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .flatMap((e: any) => e.markets ?? [])
        .map(toMarket)
        .filter((m): m is Market => m !== null);
    }
  }

  if (markets.length === 0) {
    const res = await fetch(
      `${GAMMA}/markets?active=true&closed=false&limit=30&order=volume24hr&ascending=false`,
    );
    if (!res.ok) throw new Error(`Polymarket API error (${res.status})`);
    const data = await res.json();
    markets = data.map(toMarket).filter((m: Market | null): m is Market => m !== null);
  }

  const STOPWORDS = new Set(["about","show","active","market","markets","what","does","think","next","find","search","with","will","the","for","and"]);
  const queryWords = (clean || query).toLowerCase().split(/\W+/).filter((w) => (w.length > 2 || w === "ai") && !STOPWORDS.has(w));
  const relevant = queryWords.length
    ? markets.filter((m) => queryWords.some((w) => new RegExp(`\\b${w}\\b`).test(m.question.toLowerCase())))
    : markets;
  const pool = relevant.length > 0 ? relevant : markets;

  const seen = new Set<string>();
  return pool
    .filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
    .sort((a, b) => relevanceScore(b, clean || query) - relevanceScore(a, clean || query))
    .slice(0, limit);
}

export interface OrderPreview {
  market: Market;
  side: string;
  sideIndex: number;
  amountUsd: number;
  price: number;
  shares: number;
  potentialPayout: number;
  potentialProfit: number;
  impliedProbability: number;
  simulation: { ok: boolean; notes: string[] };
}

export function buildOrderPreview(
  market: Market,
  sideIndex: number,
  amountUsd: number,
): OrderPreview {
  const price = market.prices[sideIndex];
  const shares = price > 0 ? amountUsd / price : 0;
  const potentialPayout = shares; // each share pays $1 if correct
  const notes: string[] = [];

  if (amountUsd <= 0) notes.push("Amount must be greater than $0.");
  if (price <= 0.01 || price >= 0.99) notes.push("Price is at an extreme — low upside or very unlikely.");
  if (market.liquidity < amountUsd * 20) notes.push("Liquidity is thin relative to this size; expect slippage.");
  else notes.push("Liquidity comfortably covers this order size.");
  if (market.spread != null && market.spread > 0.05) notes.push(`Spread is wide (${(market.spread * 100).toFixed(1)}¢).`);
  else notes.push("Spread looks healthy for a market order.");
  notes.push("Simulated locally against live Polymarket prices — no funds moved.");

  return {
    market,
    side: market.outcomes[sideIndex],
    sideIndex,
    amountUsd,
    price,
    shares,
    potentialPayout,
    potentialProfit: potentialPayout - amountUsd,
    impliedProbability: price * 100,
    simulation: { ok: amountUsd > 0 && price > 0, notes },
  };
}

export const fmtUsd = (n: number) =>
  n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: n >= 1000 ? 0 : 2 });

export const fmtCompact = (n: number) =>
  "$" + Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(n);
