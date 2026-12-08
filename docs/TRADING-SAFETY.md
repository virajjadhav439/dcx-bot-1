# Trading safety rules and implementation boundaries

- Live execution is off by default in both `.env.example` and MongoDB defaults.
- Production manual orders require `LIVE_TRADING_ENABLED=true`, `LIVE_TRADING_ACK=I_UNDERSTAND_LIVE_ORDERS`, the dashboard live switch, the Master Bot switch, `DASHBOARD_ADMIN_TOKEN`, explicit UI confirmation, no existing active position/open order, valid instrument metadata, and signed CoinDCX API success.
- Exactly one active position or open order is permitted by the local/exchange guard.
- No minimum number of trades is forced. Asia/New York targets are planning quotas only; lack of an A-quality setup means HOLD.
- Confidence below 70 is HOLD. 70–84 uses the standard 10% margin tier and max -20% isolated-margin ROE stop; 85–100 uses 25% and max -10% ROE stop. Confidence is not a statistically calibrated probability.
- SL must be negative %ROE; TP must be positive %ROE. Approximate price conversion uses `price move ≈ ROE / leverage` for a linear isolated position before fees, funding, slippage, rounding and exchange margin mechanics.
- Instrument quantity/price increments and leverage tiers are checked before an order. Do not assume 90x is available.
- Limit-order TP/SL is pending until exchange confirms the position is active. Reconcile and confirm protection directly in CoinDCX before relying on it.
- News guard blocks entries ± configured minutes around selected-impact currencies. If the calendar is stale (>10 minutes in this starter) and news protection is ON, entries fail closed.
- This starter does not auto-close at session end and does not automatically move stops to breakeven/trailing. Those controls must remain unarmed until position update/cancel/replace semantics and PnL are verified on the exchange.
- Never retry a potentially accepted order blindly after a timeout. First reconcile open orders/positions to prevent duplicate orders.

- The current VWAP value is a daily UTC VWAP proxy. It is not recalculated at Asia/London/New York session boundaries yet.
- Manual dashboard AI analysis includes a chart screenshot when supported by the browser. Scheduled VPS analysis is headless and sends structured candle/indicator data, not a rendered chart image.
