const io = require("socket.io-client");
const env = require("../../../config/env");
const { TIMEFRAMES } = require("../../../utils/timeframes");

const STREAM_TIMEFRAMES = ["1m", "5m", "15m", "1h", "4h", "1d"];

class CoinDCXMarketStream {
  constructor(ioServer) {
    this.ioServer = ioServer;
    this.socket = null;
    this.status = "disconnected";
    this.lastMessageAt = null;
    this.subscriptions = new Set();
    this.latestPrices = {};
  }

  start({ pairs = [], primaryPair } = {}) {
    if (!env.marketStreamEnabled) {
      this.status = "disabled";
      return;
    }
    if (this.socket) return;
    this.status = "connecting";
    this.socket = io(env.marketSocketUrl, {
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000,
      timeout: 20000
    });

    this.socket.on("connect", () => {
      this.status = "connected";
      this.broadcast("market:status", this.getStatus());
      this.join("currentPrices@futures@rt");
      const distinct = [...new Set([primaryPair, ...(pairs || [])].filter(Boolean))];
      for (const pair of distinct) {
        for (const tf of STREAM_TIMEFRAMES) this.join(`${pair}_${tf}-futures`);
        this.join(`${pair}@orderbook@50-futures`);
        this.join(`${pair}@prices-futures`);
        this.join(`${pair}@trades-futures`);
      }
      this.startHeartbeat();
    });

    this.socket.on("disconnect", reason => {
      this.status = "disconnected";
      this.stopHeartbeat();
      this.broadcast("market:status", { ...this.getStatus(), reason });
    });
    this.socket.on("connect_error", error => {
      this.status = "error";
      this.broadcast("market:status", { ...this.getStatus(), error: error.message });
    });

    this.socket.on("candlestick", response => {
      this.lastMessageAt = new Date();
      this.broadcast("market:candle", response?.data || response);
    });
    this.socket.on("depth-snapshot", response => {
      this.lastMessageAt = new Date();
      this.broadcast("market:orderbook", response?.data || response);
    });
    this.socket.on("currentPrices@futures#update", response => {
      this.lastMessageAt = new Date();
      const data = response?.data || response;
      if (data?.prices) this.latestPrices = { ...this.latestPrices, ...data.prices };
      this.broadcast("market:prices", data);
    });
    this.socket.on("new-trade", response => {
      this.lastMessageAt = new Date();
      this.broadcast("market:trade", response?.data || response);
    });
    this.socket.on("price-change", response => {
      this.lastMessageAt = new Date();
      this.broadcast("market:price-change", response?.data || response);
    });
  }

  join(channelName) {
    if (!this.socket?.connected || this.subscriptions.has(channelName)) return;
    this.socket.emit("join", { channelName });
    this.subscriptions.add(channelName);
  }

  startHeartbeat() {
    this.stopHeartbeat();
    // CoinDCX Futures socket sample sends a ping every 25 seconds.
    this.heartbeat = setInterval(() => {
      if (this.socket?.connected) this.socket.emit("ping", { data: "Ping message" });
    }, 25_000);
  }

  stopHeartbeat() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }

  broadcast(event, data) {
    this.ioServer?.emit(event, data);
  }

  getStatus() {
    return {
      status: this.status,
      connected: this.status === "connected",
      lastMessageAt: this.lastMessageAt,
      subscriptions: [...this.subscriptions],
      privateAccountStream: "not-configured"
    };
  }

  async refreshSubscriptions({ pairs = [], primaryPair } = {}) {
    if (!this.socket?.connected) return;
    for (const channel of this.subscriptions) this.socket.emit("leave", { channelName: channel });
    this.subscriptions.clear();
    this.join("currentPrices@futures@rt");
    const distinct = [...new Set([primaryPair, ...(pairs || [])].filter(Boolean))];
    for (const pair of distinct) {
      for (const tf of STREAM_TIMEFRAMES) this.join(`${pair}_${tf}-futures`);
      this.join(`${pair}@orderbook@50-futures`);
      this.join(`${pair}@prices-futures`);
      this.join(`${pair}@trades-futures`);
    }
  }

  stop() {
    this.stopHeartbeat();
    this.socket?.disconnect();
    this.socket = null;
    this.status = "disconnected";
  }
}

module.exports = { CoinDCXMarketStream };
