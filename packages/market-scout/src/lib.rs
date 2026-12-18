//! MarketScout — Aomi Prediction Market Scout (SDK 8).
//!
//! Tools:
//! - `search_markets`: natural-language discovery over Polymarket's Gamma API.
//! - `simulate_position`: order preview maths; never places an order.

use aomi_sdk::{http, Ctx, Outcome, Result, Tool};

const GAMMA: &str = "https://gamma-api.polymarket.com";

#[derive(serde::Deserialize, schemars::JsonSchema)]
pub struct SearchArgs {
    /// Topic to search, e.g. "AI regulation" or "Fed decision".
    pub query: String,
    /// Maximum markets to return. Defaults to 5.
    pub limit: Option<u32>,
}

pub struct SearchMarkets;

impl Tool for SearchMarkets {
    const NAME: &'static str = "search_markets";
    const DESCRIPTION: &'static str =
        "Search active Polymarket prediction markets by topic. Returns ranked markets with Yes/No prices, volume, liquidity and end dates.";

    type Args = SearchArgs;

    async fn run(args: SearchArgs, _ctx: &Ctx) -> Result<Outcome> {
        let limit = args.limit.unwrap_or(5).clamp(1, 10);
        let url = format!(
            "{GAMMA}/public-search?q={}&limit_per_type=10&events_status=active",
            urlencode(&args.query)
        );
        let body: serde_json::Value = http::get(url).send().await?.json()?;

        let mut markets = Vec::new();
        if let Some(events) = body["events"].as_array() {
            for event in events {
                if let Some(list) = event["markets"].as_array() {
                    for raw in list {
                        if let Some(market) = summarise(raw) {
                            markets.push(market);
                        }
                    }
                }
            }
        }
        // Smart ranking parity with the frontend:
        // relevance (whole-word query hits) + log volume + log liquidity.
        let query = args.query.to_lowercase();
        let words: Vec<&str> = query
            .split(|c: char| !c.is_alphanumeric())
            .filter(|w| w.len() > 2 || *w == "ai")
            .collect();
        let score = |m: &serde_json::Value| -> f64 {
            let question = m["question"].as_str().unwrap_or("").to_lowercase();
            let hits = words.iter().filter(|w| {
                question.split(|c: char| !c.is_alphanumeric()).any(|t| t == **w)
            }).count();
            let relevance = if words.is_empty() { 0.0 } else { hits as f64 / words.len() as f64 };
            relevance * 100.0
                + (m["volume_24hr"].as_f64().unwrap_or(0.0) + 1.0).log10() * 4.0
                + (m["liquidity"].as_f64().unwrap_or(0.0) + 1.0).log10() * 2.0
        };
        markets.retain(|m| {
            let question = m["question"].as_str().unwrap_or("").to_lowercase();
            words.iter().any(|w| question.split(|c: char| !c.is_alphanumeric()).any(|t| t == *w))
        });
        markets.sort_by(|a, b| score(b).partial_cmp(&score(a)).unwrap_or(std::cmp::Ordering::Equal));
        markets.truncate(limit as usize);

        Ok(Outcome::data(serde_json::json!({
            "query": args.query,
            "count": markets.len(),
            "markets": markets,
        })))
    }
}

#[derive(serde::Deserialize, schemars::JsonSchema)]
pub struct SimulateArgs {
    /// Polymarket market id from search_markets.
    pub market_id: String,
    /// Side to take: "Yes" or "No". Defaults to Yes.
    pub side: Option<String>,
    /// Position size in USD. Defaults to 25.
    pub amount_usd: Option<f64>,
}

pub struct SimulatePosition;

impl Tool for SimulatePosition {
    const NAME: &'static str = "simulate_position";
    const DESCRIPTION: &'static str =
        "Simulate a Yes/No position on a Polymarket market: price, shares, potential payout and profit, liquidity check. Never places an order or moves funds.";

    type Args = SimulateArgs;

    async fn run(args: SimulateArgs, _ctx: &Ctx) -> Result<Outcome> {
        let amount = args.amount_usd.unwrap_or(25.0);
        if amount <= 0.0 {
            return Err(aomi_sdk::err("invalid_amount", "Amount must be greater than $0."));
        }
        let url = format!("{GAMMA}/markets/{}", args.market_id);
        let raw: serde_json::Value = http::get(url).send().await?.json()?;
        let market = summarise(&raw)
            .ok_or_else(|| aomi_sdk::err("market_inactive", "Market not found or not active."))?;

        let side = args.side.unwrap_or_else(|| "Yes".to_string());
        let outcomes = market["outcomes"].as_array().cloned().unwrap_or_default();
        let prices = market["prices"].as_array().cloned().unwrap_or_default();
        let index = outcomes.iter().position(|o| {
            o.as_str().unwrap_or("").eq_ignore_ascii_case(&side)
        }).ok_or_else(|| aomi_sdk::err("invalid_side", "Side must match a market outcome."))?;

        let price = prices.get(index).and_then(|p| p.as_f64()).unwrap_or(0.0);
        if price <= 0.0 {
            return Err(aomi_sdk::err("invalid_price", "Market price unavailable."));
        }
        let shares = amount / price;
        let liquidity = market["liquidity"].as_f64().unwrap_or(0.0);

        Ok(Outcome::data(serde_json::json!({
            "market": market["question"],
            "side": outcomes[index],
            "price": price,
            "implied_probability_pct": round2(price * 100.0),
            "amount_usd": amount,
            "shares": round2(shares),
            "potential_payout_usd": round2(shares),
            "potential_profit_usd": round2(shares - amount),
            "simulation": {
                "ok": true,
                "notes": [
                    if liquidity < amount * 20.0 {
                        "Liquidity is thin relative to this size; expect slippage."
                    } else {
                        "Liquidity comfortably covers this order size."
                    },
                    "Simulated against live Polymarket prices — no funds moved."
                ]
            }
        })))
    }
}

fn summarise(raw: &serde_json::Value) -> Option<serde_json::Value> {
    if raw["closed"].as_bool() == Some(true) || raw["active"].as_bool() == Some(false) {
        return None;
    }
    let outcomes = parse_string_array(&raw["outcomes"]);
    let prices: Vec<f64> = parse_string_array(&raw["outcomePrices"])
        .iter().filter_map(|p| p.parse().ok()).collect();
    if outcomes.len() < 2 || prices.len() < 2 {
        return None;
    }
    Some(serde_json::json!({
        "id": raw["id"].as_str().unwrap_or_default(),
        "question": raw["question"],
        "slug": raw["slug"],
        "outcomes": outcomes,
        "prices": prices,
        "volume": number(&raw["volumeNum"], &raw["volume"]),
        "volume_24hr": number(&raw["volume24hr"], &raw["volume24hr"]),
        "liquidity": number(&raw["liquidityNum"], &raw["liquidity"]),
        "end_date": raw["endDate"],
    }))
}

fn parse_string_array(value: &serde_json::Value) -> Vec<String> {
    match value {
        serde_json::Value::Array(items) =>
            items.iter().filter_map(|i| i.as_str().map(String::from)).collect(),
        serde_json::Value::String(text) =>
            serde_json::from_str(text).unwrap_or_default(),
        _ => Vec::new(),
    }
}

fn number(primary: &serde_json::Value, fallback: &serde_json::Value) -> f64 {
    primary.as_f64()
        .or_else(|| primary.as_str().and_then(|s| s.parse().ok()))
        .or_else(|| fallback.as_f64())
        .or_else(|| fallback.as_str().and_then(|s| s.parse().ok()))
        .unwrap_or(0.0)
}

fn urlencode(text: &str) -> String {
    text.chars().map(|c| match c {
        'A'..='Z' | 'a'..='z' | '0'..='9' | '-' | '_' | '.' | '~' => c.to_string(),
        ' ' => "%20".to_string(),
        _ => format!("%{:02X}", c as u32),
    }).collect()
}

fn round2(n: f64) -> f64 { (n * 100.0).round() / 100.0 }

aomi_sdk::package!(SearchMarkets, SimulatePosition);
