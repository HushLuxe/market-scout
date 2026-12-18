import type { OrderPreview as Preview } from "../lib/polymarket";
import { fmtUsd } from "../lib/polymarket";

interface Props {
  preview: Preview;
  wallet: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function OrderPreview({ preview, wallet, onConfirm, onCancel }: Props) {
  return (
    <article className="order-preview">
      <h3>🧾 Order preview — simulated, nothing sent yet</h3>
      <p className="order-question">{preview.market.question}</p>
      <dl>
        <div><dt>Side</dt><dd className={preview.sideIndex === 0 ? "yes-text" : "no-text"}>{preview.side}</dd></div>
        <div><dt>Price</dt><dd>{Math.round(preview.price * 100)}¢ ({preview.impliedProbability.toFixed(1)}% implied)</dd></div>
        <div><dt>You pay</dt><dd>{fmtUsd(preview.amountUsd)}</dd></div>
        <div><dt>Shares</dt><dd>{preview.shares.toFixed(2)}</dd></div>
        <div><dt>If correct, payout</dt><dd>{fmtUsd(preview.potentialPayout)}</dd></div>
        <div><dt>Potential profit</dt><dd className="yes-text">+{fmtUsd(preview.potentialProfit)}</dd></div>
      </dl>
      <div className="simulation">
        <strong>{preview.simulation.ok ? "✅ Simulation passed" : "⚠️ Simulation warnings"}</strong>
        <ul>{preview.simulation.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </div>
      <div className="card-actions">
        <button className="primary" onClick={onConfirm}>
          {wallet ? "Confirm & sign with wallet" : "Connect wallet to confirm"}
        </button>
        <button className="ghost" onClick={onCancel}>Cancel</button>
      </div>
      <p className="fine-print">
        Non-custodial: MarketScout never holds funds. Final signing happens in your wallet
        through the Aomi transaction pipeline.
      </p>
    </article>
  );
}
