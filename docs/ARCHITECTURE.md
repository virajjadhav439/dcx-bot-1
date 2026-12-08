# Architecture notes

## Runtime boundaries

- **React frontend:** display, chart selection, settings draft, explicit user confirmations. It never holds CoinDCX or DeepSeek API keys.
- **Express backend:** sole owner of exchange secrets, API signing, rate limiting, AI requests, risk checks, database writes and order submission.
- **MongoDB:** `AppSettings` (current settings), `SettingsSnapshot` (versioned changes), `AiAnalysis` (model inputs/decisions), `ApiCallLog` (request outcomes), `Trade` (order/trade audit), `NewsEvent` (calendar cache).
- **CoinDCX public Socket.IO:** live Futures prices/candles/order book. Private account stream is deliberately not configured until private authentication is verified.
- **CoinDCX REST:** market snapshots, instrument metadata, balances, positions and order operations.
- **DeepSeek:** structured JSON market-analysis decisions; the model has no API key for CoinDCX and does not call order routes directly.

## Data flow

1. Public market Socket.IO events are emitted by the backend through its own Socket.IO server to browser clients.
2. REST candle requests recover missed data and provide historical OHLCV; the chart is not polled every few milliseconds.
3. On a configured frequency boundary, the scheduler obtains a market snapshot across 1m/3m/5m/15m/1h/4h/1d, indicators, order-book imbalance, cross-asset returns/correlation, news and session context.
4. DeepSeek returns a JSON decision. The backend validates schema/action/confidence and persists the request summary and decision.
5. This starter does not auto-submit the AI decision. Manual execution has separate live gates, one-position check, instrument validation, news guard and explicit confirmation.
6. Settings are saved only when the dashboard user clicks Save. Every changed version is recorded in `SettingsSnapshot`.

## Extension points

- `services/exchange/coindcx`: add authenticated private websocket after API access is verified.
- `services/trading`: add state reconciliation, automatic AI execution, break-even/trailing manager and session-end close only after exchange behavior is verified.
- `services/market`: add more indicators/structure heuristics behind tested pure functions.
- `services/ai`: version prompts and decision schema; keep validation in code.
- `models`: add fill events/closed position records for PnL reconciliation.


## Socket client compatibility

CoinDCX Futures public Socket.IO uses `socket.io-client` v2.4.0 per its setup instructions. This backend pins that version for the exchange connection. The frontend package separately uses Socket.IO v4 to connect to the project's own Socket.IO v4 server; these clients are in separate npm packages and do not share a dependency tree.
