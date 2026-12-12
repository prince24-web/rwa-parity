# RWA Parity — Solana Tokenized Stocks & Commodities Terminal

> **Long Tail: A Solana Hackathon** (*Trading & Financial Markets Track*)
> Live Solana DEX vs. global reference price dislocations, 7-day spread Z-scores, cross-issuer parity, and router slippage breakeven math for tokenized stocks, ETFs, and commodities on Solana.

* **Live App:** [https://rwa-parity-delta.vercel.app](https://rwa-parity-delta.vercel.app)
* **Data Attribution:** Powered by [CoinGecko API](https://www.coingecko.com/en/api)

---

## Screenshots

### 1. Live Solana RWA Parity Board
![RWA Parity Board](docs/screenshots/01-parity-board.png)

### 2. Dislocation Inspector, Cross-Issuer Parity & 7-Day Spread Chart
![Dislocation Inspector](docs/screenshots/02-dislocation-inspector.png)

### 3. True Net Edge Calculator, Max Profitable Size & Zero-Cost Mainnet Dry-Run
![True Net Edge and Mainnet Dry-Run](docs/screenshots/03-true-net-edge-dry-run.png)

### 4. Paper Trading Desk ($10K Virtual USDC) & Spread Convergence Tracking
![Paper Trading Desk](docs/screenshots/04-paper-desk.png)

---

## The Problem

Wall Street closes at 4:00 PM ET and on weekends, while Solana DEXes (**Raydium CLMM, Orca, Meteora**) trade tokenized Real-World Assets (RWAs) — such as **NVIDIA (`NVDAx`), Tesla (`TSLAx`), S&P 500 (`SPYx`), Nasdaq (`QQQx`), SpaceX (`SPCXx`), and Gold (`PAXG`/`XAUT`)** — 24/7.

Because long-tail Solana RWA pools are thinner than traditional order books:
1. **Silent Premiums & Discounts:** Onchain prices routinely dislocate **0.5% to 10%+** away from global reference prices during overnight/weekend sessions or after large swaps.
2. **The Slippage Trap:** A headline `+1.5%` premium looks profitable until DEX price impact and pool fees eat `2.1%`, turning an apparent arbitrage into a net loss.
3. **Multi-Issuer Fragmentation:** The same underlying stock (e.g., NVIDIA) trades across multiple Solana issuers (**xStocks, Ondo Finance, Backpack Securities**) with wildly different liquidity depths and spreads.

**RWA Parity** unifies live dislocation discovery, 7-day statistical mean-reversion analytics, live Solana swap routing, zero-cost mainnet dry-runs, and risk-free paper trading in one matte dark terminal.

---

## Key Features

* **Live Solana RWA Parity Board:** Dynamically tracks top CoinGecko RWAs with active Solana SPL / Token-2022 contracts across **Stocks, ETFs, and Commodities** — sortable by Widest Spread, Liquidity, 24h Volume, or Market Cap.
* **US TradFi Market Clock:** `America/New_York` DST-aware clock tracking NYSE/NASDAQ sessions (`Regular Open`, `Pre-Market`, `After-Hours`, `Overnight Closed`, `Weekend`, `2026 Holidays`) with Gap Risk level and countdown to next open.
* **Cross-Issuer Parity Switcher:** Compare multiple Solana issuers of the same underlying stock/ETF/commodity side-by-side (e.g., xStocks vs. Backpack vs. Ondo), with automatic `Thin` liquidity badges.
* **7-Day Spread Analytics & Dual Charts:** 168 aligned hourly candles computing rolling **7d Spread Z-Score**, **empirical 24h Mean-Reversion Rate**, and **7d Spread Range** with interactive `Spread (bps)` and `Price Overlay ($)` charts.
* **True Net Edge & Max Profitable Size Calculator:** Routes live Solana swap quotes (`Raydium Trade API` → `Jupiter Swap v1` fallback → calibrated `Pool-Depth AMM Model`) across 4 trade sizes (`$500`, `$2.5K`, `$10K`, `$25K`) to calculate exact **Price Impact + Pool Fee breakeven** and **Max Profitable Trade Size**.
* **Zero-Cost Solana Mainnet Dry-Run (`$0`):** Verifies live Solana Mainnet slot, latest blockhash, SPL Token / **Token-2022** mint program ownership, active DEX pool state, estimated compute units, and live pool prioritization fees.
* **Paper Trading Desk (`$10,000` Virtual USDC) & Onchain Wallet Scanner:** Open/close simulated parity trades with live spread convergence tracking (`Entry bps → Now bps`), connect Phantom/Solflare/Backpack via Wallet Standard, or paste any Solana mainnet address to scan both **SPL Token & Token-2022** RWA holdings.

---

## How CoinGecko API is Used

All CoinGecko requests run strictly **server-side** through the official [`@coingecko/coingecko-typescript`](https://www.npmjs.com/package/@coingecko/coingecko-typescript) Pro SDK singleton ([`src/lib/coingecko.ts`](src/lib/coingecko.ts)) with typed SDK error handling (`RateLimitError`, `NotFoundError`, `AuthenticationError`, `APIError`) and TTL in-memory caching + request deduplication. The API key is never exposed to the browser.

| CoinGecko Endpoint / SDK Method | Purpose in RWA Parity |
| :--- | :--- |
| `client.rwas.getMarkets()` | Fetches global tokenized RWA reference prices, 24h/7d changes, market caps, asset types (`stock`/`etf`/`commodity`), and 7d sparklines. |
| `client.rwas.getID(id, { tokens: true })` | Dynamically discovers every Solana SPL / Token-2022 contract address and issuer (`xStocks`, `Ondo`, `Backpack`, etc.) tracking each underlying RWA. |
| `client.rwas.marketChart.get(id, { days: "7", interval: "hourly" })` | Pulls 7 days of hourly global RWA reference prices for historical spread alignment. |
| `client.onchain.networks.tokens.multi.getAddresses()` | Batch-fetches live Solana DEX prices, decimals, total liquidity (TVL), 24h DEX volume, and top pool metadata (`include=top_pools`). |
| `client.onchain.networks.tokens.pools.get()` | Retrieves all active Solana DEX pools (Raydium CLMM, Orca, Meteora) with pool-level price, TVL, 24h volume, and buy/sell counts. |
| `client.onchain.networks.pools.ohlcv.getTimeframe("hour")` | Fetches 168 hourly Solana DEX candles (oriented to the RWA token mint) to align against global reference prices for **7d Z-Score** and **24h mean-reversion** stats. |
| `client.onchain.networks.pools.trades.get()` | Powers the live **Recent Onchain Swaps Tape** (20 latest swaps with USD size, execution price, anomaly flags, and Solscan tx links). |
| `client.ping.get()` | Used by `/api/health` to confirm API connectivity. |

---

## How Solana is Used

* **Solana Onchain RWA Market Data:** Every tracked asset is anchored to its real Solana SPL / **Token-2022** mint address (`platforms.solana`) and verified Raydium, Orca, and Meteora liquidity pools.
* **Live Mainnet Swap Routing (`src/lib/solana-execution.ts`):** Queries live Solana mainnet routes via **Raydium Trade API** (`transaction-v1.raydium.io/compute/swap-base-in`) with **Jupiter Swap v1** fallback to compute exact output amounts, multi-hop pool fees, price impact, and effective execution prices vs. global reference.
* **Live Solana Mainnet RPC Verification (`POST /api/solana/simulate`):** Uses `@solana/web3.js` (`Connection`, `PublicKey`) to verify live mainnet slot, blockhash, mint ownership (`SPL Token` vs. `Token-2022`), live token supply, pool account state, and `getRecentPrioritizationFees` for `$0` gas.
* **Solana Wallet Adapter (`src/components/SolanaProvider.tsx`):** Wallet Standard integration supporting **Phantom, Solflare, Backpack**, and other Solana browser wallets.
* **SPL + Token-2022 Portfolio Scanner (`GET /api/solana/wallet`):** Queries `getBalance` and `getParsedTokenAccountsByOwner` across both `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` (SPL Token) and `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` (Token-2022) to value any Solana wallet's live RWA holdings.

---

## Setup & Local Development

### Prerequisites
* Node.js `>= 20.18`
* A **CoinGecko Pro / Analyst API Key** ([docs.coingecko.com](https://docs.coingecko.com/))

### 1. Clone & Install
```bash
git clone https://github.com/prince24-web/rwa-parity.git
cd rwa-parity
npm install --legacy-peer-deps
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and add your CoinGecko Pro/Analyst API key:
```bash
cp .env.example .env.local
```

```env
COINGECKO_PRO_API_KEY=your_coingecko_pro_api_key_here
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
```
*(Never commit `.env.local` — it is ignored by `.gitignore`.)*

### 3. Run Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### 4. Production Build & Live API Verification
```bash
npm run build
npm run start
```
Optional verification scripts (with the server running on `http://127.0.0.1:3000`):
```bash
node scripts/verify-phase1.mjs
node scripts/verify-phase3.mjs
```

---

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── health/route.ts           # CoinGecko ping + US Market Clock
│   │   ├── parity/route.ts           # Live Solana RWA Parity Board
│   │   ├── parity/[id]/route.ts      # Asset dislocation detail (pools, 7d chart, swaps)
│   │   └── solana/
│   │       ├── quote/route.ts        # Live Raydium/Jupiter True Net Edge + size curve
│   │       ├── simulate/route.ts     # $0 Solana Mainnet RPC verification
│   │       └── wallet/route.ts       # Mainnet SPL + Token-2022 wallet scanner
│   ├── globals.css                   # Matte dark Phantom-style design tokens
│   ├── layout.tsx                    # Root layout + SolanaProvider
│   └── page.tsx                      # Entry page
├── components/
│   ├── TopBar.tsx                    # Market Clock popover, Desk & Solana Wallet Connect
│   ├── SummaryStrip.tsx              # 4-card market overview strip
│   ├── ParityTable.tsx               # Filterable, sortable RWA Parity Board
│   ├── DislocationDrawer.tsx         # Slide-over inspector + cross-issuer switcher
│   ├── SpreadChart.tsx               # Interactive Recharts Spread (bps) & Price Overlay
│   ├── ExecutionSimulator.tsx        # True Net Edge, Max Size, Mainnet Dry-Run & Paper Trade
│   ├── PortfolioDrawer.tsx           # $10K Paper Trading Desk + Onchain Wallet Scanner
│   ├── SolanaProvider.tsx            # Wallet Standard provider
│   └── ParityTerminal.tsx            # Main terminal orchestrator + floating sync toast
└── lib/
    ├── coingecko.ts                  # Server-side CoinGecko SDK singleton + TTL cache
    ├── market-clock.ts               # US NYSE/NASDAQ session & gap-risk clock
    ├── parity-math.ts                # Spread, OHLCV alignment, Z-score, reversion math
    ├── rwa-engine.ts                 # CoinGecko RWAs + Solana Onchain orchestration
    ├── solana-execution.ts           # Raydium/Jupiter quoting, RPC dry-run & wallet scan
    ├── paper-portfolio.ts            # Persistent $10K paper desk state & convergence PnL
    └── format.ts                     # Currency, bps, percentage & address formatters
```

---

## Attribution

Market, RWA, and Solana onchain DEX pool data powered by **[CoinGecko API](https://www.coingecko.com/en/api)**.
