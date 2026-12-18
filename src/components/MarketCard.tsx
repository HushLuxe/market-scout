import { useState } from "react";
import type { Market } from "../lib/polymarket";
import { fmtCompact } from "../lib/polymarket";

interface Props {
  market: Market;
  onPrepare: (market: Market, sideIndex: number, amount: number) => void;
}

export default function MarketCard({ market, onPrepare }: Props) {
  const [amount, setAmount] = useState(25);
  const [expanded, setExpanded] = useState(false);
  const end = new Date(market.endDate);

  return (
    <article className="market-card">
      <div className="market-head">
        {market.image && <img src={market.image} alt="" className="market-img" />}
        <h3>{market.question}</h3>
      </div>

      <div className="outcomes">
        {market.outcomes.map((outcome, i) => (
          <button
            key={outcome}
            className={`outcome ${i === 0 ? "yes" : "no"}`}
            onClick={() => onPrepare(market, i, amount)}
            title={`Prepare a ${outcome} position`}
          >
            <span>{outcome}</span>
            <strong>{Math.round(market.prices[i] * 100)}¢</strong>
          </button>
        ))}
      </div>

      <div className="prob-bar" aria-hidden="true">
        <div className="prob-yes" style={{ width: `${market.prices[0] * 100}%` }} />
      </div>
      <div className="meta-row">
        <span>Vol {fmtCompact(market.volume)}</span>
        <span>24h {fmtCompact(market.volume24hr)}</span>
        <span>Liquidity {fmtCompact(market.liquidity)}</span>
        <span>Ends {end.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
      </div>

      <div className="card-actions">
        <label>
          $ <input type="number" min={1} value={amount}
            onChange={(e) => setAmount(Math.max(Number(e.target.value) || 0, 0))} />
        </label>
        <button className="ghost" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Hide details" : "View details"}
        </button>
        <a className="ghost link" href={`https://polymarket.com/event/${market.slug}`}
          target="_blank" rel="noreferrer">Polymarket ↗</a>
      </div>

      {expanded && (
        <p className="description">
          {market.description.slice(0, 420)}{market.description.length > 420 ? "…" : ""}
        </p>
      )}
    </article>
  );
}
