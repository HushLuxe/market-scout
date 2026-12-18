import { useEffect, useRef, useState } from "react";
import MarketCard from "./components/MarketCard";
import OrderPreviewCard from "./components/OrderPreview";
import {
  buildOrderPreview,
  searchMarkets,
  type Market,
  type OrderPreview,
} from "./lib/polymarket";
import "./App.css";

interface Message {
  role: "user" | "agent";
  text: string;
  markets?: Market[];
  preview?: OrderPreview;
}

const EXAMPLES = [
  "Show active markets about AI regulation",
  "Markets about the next Fed decision",
  "Top Bitcoin markets",
  "What does the market think about the next election?",
];

declare global {
  interface Window {
    ethereum?: { request: (args: { method: string }) => Promise<string[]> };
  }
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [aomiStatus, setAomiStatus] = useState("");
  const [wallet, setWallet] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function ask(query: string) {
    const q = query.trim();
    if (!q || loading) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text: q }]);
    setLoading(true);
    setAomiStatus("Aomi is searching Polymarket markets…");
    try {
      const markets = await searchMarkets(q, 5);
      setMessages((m) => [
        ...m,
        {
          role: "agent",
          text: markets.length
            ? `Here are the ${markets.length} most relevant active markets I found, ranked by relevance, volume and liquidity. Tap Yes or No on any card to preview a position — I'll simulate it before anything touches your wallet.`
            : "I couldn't find active markets for that. Try a broader topic.",
          markets,
        },
      ]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        { role: "agent", text: `Something went wrong reaching Polymarket: ${(err as Error).message}` },
      ]);
    } finally {
      setLoading(false);
      setAomiStatus("");
    }
  }

  function prepare(market: Market, sideIndex: number, amount: number) {
    const preview = buildOrderPreview(market, sideIndex, amount || 25);
    setMessages((m) => [
      ...m,
      { role: "user", text: `Prepare a $${amount || 25} ${preview.side} position on: ${market.question}` },
      {
        role: "agent",
        text: "Aomi simulated this position against live prices. Review it carefully — nothing has been sent or signed. Your wallet signs only if you confirm.",
        preview,
      },
    ]);
  }

  async function connectWallet(): Promise<string | null> {
    if (!window.ethereum) {
      setToast("No wallet found in this browser. Install MetaMask or open in a wallet browser.");
      return null;
    }
    try {
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
      setWallet(accounts[0]);
      return accounts[0];
    } catch {
      setToast("Wallet connection was declined.");
      return null;
    }
  }

  async function confirmOrder() {
    const account = wallet ?? (await connectWallet());
    if (!account) return;
    setToast(
      "Wallet connected. In the Aomi deployment this step hands the simulated order to the Aomi pipeline for signing — no funds move from this preview.",
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">🔭 MarketScout <span className="aomi-badge">Powered by Aomi</span></div>
        <button className="wallet-btn" onClick={connectWallet}>
          {wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : "Connect wallet"}
        </button>
      </header>

      <main className="chat">
        {messages.length === 0 && (
          <section className="hero">
            <h1>Ask the market anything.</h1>
            <p>
              MarketScout is an Aomi agent that discovers Polymarket prediction markets in
              plain language, explains the odds, and simulates a position before your
              wallet ever signs. Non-custodial, always.
            </p>
            <div className="examples">
              {EXAMPLES.map((ex) => (
                <button key={ex} onClick={() => ask(ex)}>{ex}</button>
              ))}
            </div>
          </section>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`message ${msg.role}`}>
            <div className="bubble">
              <p>{msg.text}</p>
              {msg.markets?.map((market) => (
                <MarketCard key={market.id} market={market} onPrepare={prepare} />
              ))}
              {msg.preview && (
                <OrderPreviewCard
                  preview={msg.preview}
                  wallet={wallet}
                  onConfirm={confirmOrder}
                  onCancel={() => setToast("Order preview cancelled. Nothing was sent.")}
                />
              )}
            </div>
          </div>
        ))}

        {loading && <div className="message agent"><div className="bubble typing">{aomiStatus || "Scouting markets…"}</div></div>}
        <div ref={bottomRef} />
      </main>

      {toast && <div className="toast" onClick={() => setToast("")}>{toast}</div>}

      <form
        className="composer"
        onSubmit={(e) => { e.preventDefault(); ask(input); }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about a topic — e.g. markets about AI regulation"
        />
        <button type="submit" disabled={loading || !input.trim()}>Scout</button>
      </form>

      <footer>Powered by Aomi · Live data from Polymarket · Not financial advice</footer>
    </div>
  );
}
