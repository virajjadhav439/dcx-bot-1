const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  mongoUri: process.env.MONGO_URI || "mongodb://127.0.0.1:27017/dcx_ai_bot",
  coindcx: {
    apiKey: process.env.COINDCX_API_KEY || "",
    apiSecret: process.env.COINDCX_API_SECRET || "",
    baseUrl: (process.env.COINDCX_BASE_URL || "https://api.coindcx.com").replace(/\/+$/, ""),
    publicBaseUrl: (process.env.COINDCX_PUBLIC_BASE_URL || "https://public.coindcx.com").replace(/\/+$/, ""),
    forceIpv4: process.env.COINDCX_FORCE_IPV4 === "true",
    maxRps: Number(process.env.COINDCX_MAX_RPS || 16),
    maxRpm: Number(process.env.COINDCX_MAX_RPM || 960),
    timeoutMs: Number(process.env.COINDCX_REQUEST_TIMEOUT_MS || 15000)
  },
  deepseek: {
    apiKey: process.env.DEEPSEEK_API_KEY || "",
    baseUrl: (process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, ""),
    model: process.env.DEEPSEEK_MODEL || "deepseek-flash",
    timeoutMs: Number(process.env.DEEPSEEK_TIMEOUT_MS || 45000)
  },
  defaultPair: process.env.DEFAULT_PAIR || "B-BTC_USDT",
  defaultMarginCurrency: process.env.DEFAULT_MARGIN_CURRENCY || "INR",
  defaultAnalysisFrequency: process.env.DEFAULT_ANALYSIS_FREQUENCY || "5m",
  defaultTimezone: process.env.DEFAULT_TIMEZONE || "Asia/Kolkata",
  forexFactoryFeedUrl: process.env.FOREX_FACTORY_FEED_URL || "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
  newsRefreshMinutes: Number(process.env.NEWS_REFRESH_MINUTES || 5),
  marketStreamEnabled: process.env.MARKET_STREAM_ENABLED !== "false",
  marketSocketUrl: process.env.MARKET_SOCKET_URL || "wss://stream.coindcx.com",
  liveTradingEnabled: process.env.LIVE_TRADING_ENABLED === "true",
  liveTradingAck: process.env.LIVE_TRADING_ACK || "",
  dashboardAdminToken: process.env.DASHBOARD_ADMIN_TOKEN || ""
};

if (!Number.isFinite(env.port) || env.port < 1 || env.port > 65535) {
  throw new Error("PORT must be a valid TCP port");
}
if (env.coindcx.maxRps < 1 || env.coindcx.maxRps > 16) {
  throw new Error("COINDCX_MAX_RPS must be between 1 and the documented general limit of 16");
}
if (env.coindcx.maxRpm < 1 || env.coindcx.maxRpm > 960) {
  throw new Error("COINDCX_MAX_RPM must be between 1 and the documented general limit of 960");
}

module.exports = env;
