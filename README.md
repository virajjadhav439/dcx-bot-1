# DCX AI Bot-1 — Modular starter

A modular MERN/JavaScript control plane for CoinDCX Futures market data, DeepSeek candle analysis, account snapshots, news blackout checks, settings snapshots, trade audit history and guarded manual execution.

> **This ZIP is a tested software starter, not a verified live-trading deployment.** The private CoinDCX API credentials and DeepSeek key are supplied only through a local `backend/.env`. Real account verification must be run from the user's VPS. The package does not contain any real credentials.

## What is included

- React dashboard styled around the supplied DCX AI Bot-1 sketches (graphite/green palette).
- Express API, MongoDB/Mongoose persistence, modular controllers/services/routes.
- Seven chart intervals: 1m, 3m, 5m, 15m, 1h, 4h, 1d. 3m is aggregated from 1m, 15m from 5m, and 4h from 1h; incomplete derived buckets are excluded until the larger candle closes.
- CoinDCX public Futures candles, instrument metadata, order book, trades and public Socket.IO market stream. CoinDCX’s socket dependency is pinned to its documented `socket.io-client` 2.4.0; the frontend uses Socket.IO 4.x only for the app-owned backend socket.
- DeepSeek JSON analysis prompt for candle health, buyers/sellers, displacement, volume, EMA12/200, RSI, ATR, ADX, daily UTC VWAP proxy, market structure, BOS/CHoCH, liquidity sweeps, FVG/IFVG retests, breakout confirmation, correlation, sessions and news. Manual dashboard analysis also attaches a chart screenshot when browser chart capture is available; scheduled VPS analysis uses structured candle/indicator data because it runs headlessly.
- Analysis frequencies: 30s, 1m, 2m, 3m, 5m, 15m; default 5m. Scheduled calls align to UTC interval boundaries. The 30s cadence ticks on :00 and :30; it does not guarantee a new 1m candle at the :30 tick.
- Settings save-on-change: the Save button appears only while the draft differs from the MongoDB settings snapshot. Every saved settings version is written to `SettingsSnapshot`.
- Account overview (Spot balances, Futures wallets, positions) and paginated trade history/API audit log. Options are shown as unavailable rather than fabricated because this integration does not currently expose an Options balance endpoint.
- Manual Market/Limit order ticket with confirmation, server kill switch, admin token, one-position-at-a-time check, instrument quantity/price increments and notional-based dynamic leverage-tier validation. SL/TP inputs are %ROE on isolated margin.
- TP/SL attachment after a position is visible. Limit-order TP/SL remains pending until fill; the dashboard has a reconciliation action.
- Forex Factory weekly calendar adapter with 5-minute cache, configurable impact/currencies, ±5-minute default news blackout, and fail-closed entry blocking if the feed is stale while protection is enabled.
- Ordered VPS integration verification: private CoinDCX balance → public real Futures candles → DeepSeek analysis using those real candles.
- Central REST request limiter configured up to CoinDCX’s documented general ceiling (16 requests/sec and 960/minute). This is a maximum guard, not a polling target; follow any stricter endpoint-specific limits. WebSockets carry live market updates; REST is used for initial snapshots/recovery/account operations.

## Project layout

```text
DCX_AI_Bot-1_Modular/
├── backend/
│   ├── scripts/                 # syntax + VPS integration verification
│   ├── src/
│   │   ├── config/              # environment + MongoDB
│   │   ├── controllers/         # HTTP handlers
│   │   ├── middleware/          # admin guard + errors
│   │   ├── models/              # settings/trades/logs/news/analysis
│   │   ├── routes/              # API route table
│   │   ├── services/
│   │   │   ├── ai/              # DeepSeek prompt + client
│   │   │   ├── exchange/coindcx/# signer, REST client, market streams, orders
│   │   │   ├── market/          # candle indicators + multi-timeframe snapshot
│   │   │   ├── news/            # cached Forex Factory feed + blackout
│   │   │   ├── risk/            # isolated ROE, confidence and instrument checks
│   │   │   ├── scheduler/       # aligned analysis schedule
│   │   │   ├── settings/        # defaults + versioned snapshots
│   │   │   └── trading/         # guarded order execution + TP/SL reconciliation
│   │   └── utils/
│   └── test/                    # unit tests for risk/timeframes/aggregation
├── frontend/
│   └── src/                     # React dashboard, chart, API and indicators
├── docs/
└── scripts/                     # Windows VPS helper scripts
```

## Requirements

- Node.js 20+ (Node 22 recommended)
- MongoDB Community Server running locally on the same machine as the backend (the VPS uses its own `127.0.0.1:27017` database)
- A CoinDCX API key/secret bound to the VPS's actual outbound public IP
- A DeepSeek API key
- Git for GitHub sync

## Local development on Windows

1. Copy `backend/.env.example` to `backend/.env` and enter credentials locally. Never commit `.env`.
2. Confirm MongoDB service is running:

   ```powershell
   Get-Service MongoDB
   Test-NetConnection 127.0.0.1 -Port 27017
   ```

3. Install and verify the backend:

   ```powershell
   cd backend
   npm install
   npm run check
   npm test
   npm run dev
   ```

4. In a second terminal, run the frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

5. Open the Vite URL (normally `http://localhost:5173`). The Vite dev server proxies `/api` and `/socket.io` to `http://127.0.0.1:5000`.

## Google Cloud VPS deployment (Windows Server)

The supplied workflow assumes the current VPS is Windows Server accessed through Remote Desktop. Do **not** use `sudo apt` in Windows PowerShell.

1. Install Node.js 20+, Git for Windows and MongoDB Community Server on the VPS.
2. Start MongoDB and verify it listens on loopback only:

   ```powershell
   Start-Service MongoDB
   Get-Service MongoDB
   netstat -ano | findstr :27017
   ```

   Keep MongoDB bound to `127.0.0.1`; do not expose port 27017 publicly.

3. Clone the repository once (do not deploy from a ZIP if you want `git pull` updates):

   ```powershell
   New-Item -ItemType Directory -Force C:\bots | Out-Null
   Set-Location C:\bots
   git clone YOUR_PRIVATE_GITHUB_REPOSITORY_URL dcx-bot-1
   Set-Location C:\bots\dcx-bot-1
   ```

4. Create `backend/.env` **on the VPS only** from `backend/.env.example`. Use a separate CoinDCX API key bound to the VPS static public egress IPv4. Never copy your local `.env` or commit secrets.
5. Install/build:

   ```powershell
   Set-Location C:\bots\dcx-bot-1\backend
   npm install
   Set-Location ..\frontend
   npm install
   npm run build
   Set-Location ..\backend
   npm start
   ```

   The Express server serves `frontend/dist` when the production build exists. The current starter does not install itself as a Windows service; use Windows Task Scheduler or a Windows service wrapper after verifying the app manually. The CoinDCX exchange socket client is separately pinned to the documented v2.4.0 protocol library; the React dashboard uses a modern Socket.IO v4 client to connect to the app backend.

6. For subsequent updates, push from the laptop and pull on the VPS:

   **Laptop:**
   ```powershell
   git add .
   git commit -m "Describe the change"
   git push origin main
   ```

   **VPS:**
   ```powershell
   Set-Location C:\bots\dcx-bot-1
   git pull --ff-only origin main
   Set-Location backend
   npm install
   Set-Location ..\frontend
   npm install
   npm run build
   Set-Location ..\backend
   # Restart the backend process after the build/update.
   ```

   GitHub syncs source code, not `.env` or MongoDB data. Keep the VPS `.env` and database independent. Use database backups separately.

## Integration verification — run on the VPS

After adding valid credentials to `backend/.env`, run this from the VPS:

```powershell
Set-Location C:\bots\dcx-bot-1\backend
npm run verify:integrations
```

The script performs these checks in order:

1. CoinDCX authenticated `/exchange/v1/users/balances` request. It prints field/currency counts, not actual balances.
2. CoinDCX public INR Futures 1-minute candles for the configured `DEFAULT_PAIR`.
3. DeepSeek Chat Completions request with the real candle series and calculated indicators. The prompt explicitly says not to execute trades.

A failed private balance request does not prevent the candle and DeepSeek checks from running. The report returns PASS/FAIL/SKIP/WARN. The dashboard also has a **Verify integrations** action (requires the dashboard admin token in production).

## Environment variables

See `backend/.env.example`. Important values:

- `COINDCX_API_KEY`, `COINDCX_API_SECRET`: VPS-specific, IP-bound credentials.
- `DEEPSEEK_API_KEY`: keep on backend only.
- `MONGO_URI`: default `mongodb://127.0.0.1:27017/dcx_ai_bot`.
- `COINDCX_MAX_RPS=16`, `COINDCX_MAX_RPM=960`: global general ceilings; any stricter endpoint-specific rule must also be followed.
- `NEWS_REFRESH_MINUTES=5`: cached public weekly calendar refresh.
- `LIVE_TRADING_ENABLED=false` and blank `LIVE_TRADING_ACK`: leave disarmed until VPS integration checks and exchange contract validation are complete.
- `DASHBOARD_ADMIN_TOKEN`: required in production for settings changes, manual analysis, live order and reconciliation actions.

## API routes

- `GET /api/health`, `GET /api/dashboard`, `GET /api/logs`
- `GET /api/settings`, `PUT /api/settings`, `GET /api/settings/history`
- `GET /api/market/instruments`, `GET /api/market/instrument/:pair`, `GET /api/market/candles`, `GET /api/market/orderbook`, `GET /api/market/snapshot`
- `GET /api/account/overview`, `GET /api/account/positions`
- `POST /api/ai/analyze`, `GET /api/ai/history`
- `GET /api/news/calendar`
- `GET /api/trades`, `GET /api/trades/performance`, `POST /api/trades/execute`, `POST /api/trades/reconcile`
- `POST /api/diagnostics/integrations`

## Known boundaries / not yet production-complete

These are intentional boundaries, not hidden claims:

- **Private CoinDCX authentication:** the user's existing environment previously returned 401 across Node and Python. This package does not claim the key issue is fixed. Keep the support ticket open and run the balance check from the VPS-bound IP. Do not keep regenerating keys blindly.
- **Private account WebSocket:** the public market stream is included; private account/order stream is not yet activated because private API authentication remains unresolved. Account balances/positions use REST snapshots.
- **Autonomous AI execution:** AI outputs HOLD/MARKET_BUY/MARKET_SELL/LIMIT_BUY/LIMIT_SELL and stores decisions, but this starter does not automatically dispatch AI decisions. The manual live-order route is guarded separately.
- **Trailing stop / break-even automation:** the +3% ROE threshold is stored/displayed, but an automatic trailing/breakeven manager is not armed in this starter. It requires verified live position fields and update semantics.
- **Session-end auto-close:** session definitions and the policy flag are stored; positions are not automatically closed at session boundaries in this starter.
- **Limit-order TP/SL:** TP/SL is position-level. It is not attached before a limit order fills. The user must use the reconciliation action after the fill; verify the exchange's position protection before relying on it.
- **Trade PnL sync:** order submissions and analysis outcomes are persisted. Continuous private position/closed-trade reconciliation is not complete while private account access is unverified.
- **Options balance:** displayed as unavailable unless a supported API endpoint is added; the app does not fabricate it.
- **3–4 ms dashboard cadence:** not a defensible exchange-to-browser guarantee. Socket events are rendered as they arrive; 45-second REST recovery snapshots are used for the selected chart and slower account/news snapshots.
- **Leverage:** order validation calculates approximate position notional from quantity × reference price × contract value, then checks the instrument's `dynamic_position_leverage_details`. CoinDCX documents `max_leverage_long`/`max_leverage_short` as fields to ignore. A requested 90x is rejected when its notional tier does not permit it.
- **Pips:** 100/200/300 pip horizons are planning targets. No pip-price conversion is made until a correct per-instrument `pipSize` is supplied.
- **VWAP:** the current indicator is a daily UTC VWAP proxy, not a separate VWAP calculation for each Asia/London/New York session. Treat it as context, not a session-specific signal.
- **Forex Factory:** the weekly JSON feed is a third-party accessible feed, not a guaranteed official API. It is cached; if stale while news blackout is enabled, new entries are blocked.

This is a foundation to extend. Do not enable live trading just because the dashboard renders; verify every integration and exchange-side protection first.
