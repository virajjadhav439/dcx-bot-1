# API integration references

Official references used during implementation (check the live pages before changing a payload; exchanges can change schemas):

- CoinDCX developer docs: https://docs.coindcx.com/
- CoinDCX API authentication: HMAC-SHA256 over the exact JSON payload; hex digest; `X-AUTH-APIKEY` and `X-AUTH-SIGNATURE` headers.
- CoinDCX Futures Orders Create: `POST /exchange/v1/derivatives/futures/orders/create`; validate current payload requirements and instrument metadata.
- CoinDCX Futures Position TP/SL: `POST /exchange/v1/derivatives/futures/positions/create_tpsl`; attach protection to a live position, not an unfilled limit order.
- CoinDCX Futures candles: `GET https://public.coindcx.com/market_data/candlesticks` with pair/from/to/resolution/pcode.
- CoinDCX Futures order book: public Futures order-book endpoint and Futures Socket.IO depth snapshot.
- CoinDCX Futures market socket: `wss://stream.coindcx.com`; public channel heartbeat in current docs uses a ping around every 25 seconds.
- DeepSeek Chat Completions: https://api-docs.deepseek.com/api/create-chat-completion/
- DeepSeek JSON Output: https://api-docs.deepseek.com/guides/json_mode/
- DeepSeek Vision: https://api-docs.deepseek.com/guides/vision/

## Rate limits

The current CoinDCX API reference lists a general ceiling of 16 requests/second and 960 requests/minute. This application uses those values as configurable global ceilings. Some routes also have endpoint-specific limits; the stricter limit always takes precedence. WebSocket streaming avoids repeated REST requests for market ticks. Do not saturate a limit simply because the ceiling exists. The exchange Socket.IO client must remain pinned to the documented `socket.io-client` 2.4.0; the browser dashboard uses Socket.IO v4 only to connect to this app's own Socket.IO server.

## Candle aggregation

- Native data mappings in this project: 1m from 1m; 5m from 5m; 1h from 60m; 1d from 1D.
- Derived candles: 3m from 1m; 15m from 5m; 4h from 1h.
- Derived candles are labelled as aggregated in API logs.

## News calendar

The default `nfs.faireconomy.media/ff_calendar_thisweek.json` feed is a community-accessible weekly calendar feed, not a formally guaranteed Forex Factory API. It is cached and exposed in the dashboard with stale/error status. Treat the feed as advisory and fail closed for new entries if the news blackout is on and the cached data is stale.


## Dynamic leverage tiers

CoinDCX instrument metadata includes `dynamic_position_leverage_details`. The keys are leverage levels and values are the maximum position notional permitted at that leverage. Before submitting an order, the app estimates notional as `quantity × reference price × unit_contract_value` and selects the highest tier whose maximum notional contains the estimate. If current reference price or tier metadata is missing, the order is rejected. Do not infer availability from `max_leverage_long` or `max_leverage_short`; CoinDCX docs mark those fields as ignore.
