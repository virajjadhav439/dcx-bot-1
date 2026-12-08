const http = require("http");
const { Server } = require("socket.io");
const env = require("./config/env");
const connectDB = require("./config/db");
const app = require("./app");
const { CoinDCXMarketStream } = require("./services/exchange/coindcx/marketStream.service");
const { AnalysisScheduler } = require("./services/scheduler/analysisScheduler");
const { getSettings } = require("./services/settings/settings.service");
const { runAnalysis } = require("./services/market/analysis.service");

async function main() {
  await connectDB();
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: env.clientOrigin.split(",").map(v => v.trim()), methods: ["GET", "POST"] },
    transports: ["websocket", "polling"]
  });
  app.set("io", io);

  const settings = await getSettings();
  const marketStream = new CoinDCXMarketStream(io);
  app.set("marketStream", marketStream);
  marketStream.start({ pairs: settings.referencePairs, primaryPair: settings.primaryPair });

  const scheduler = new AnalysisScheduler({
    getFrequency: async () => (await getSettings()).analysisFrequency,
    enabled: () => Boolean(env.deepseek.apiKey),
    onTick: async (meta) => {
      const currentSettings = await getSettings();
      if (!currentSettings.masterBotEnabled || !currentSettings.deepseekEnabled || !env.deepseek.apiKey) return;
      io.emit("ai:analysis-status", { status: "running", scheduledAt: meta.scheduledAt, frequency: currentSettings.analysisFrequency });
      try {
        const result = await runAnalysis();
        io.emit("ai:analysis-result", { ...result, scheduledAt: meta.scheduledAt });
        io.emit("ai:analysis-status", { status: "idle", lastCompletedAt: new Date() });
      } catch (error) {
        console.error("[AI ANALYSIS]", error.message);
        io.emit("ai:analysis-status", { status: "error", message: error.message, lastCompletedAt: new Date() });
      }
    }
  });
  scheduler.start();

  io.on("connection", socket => {
    socket.emit("market:status", marketStream.getStatus());
    socket.on("dashboard:ping", () => socket.emit("dashboard:pong", { at: Date.now() }));
  });

  httpServer.listen(env.port, "0.0.0.0", () => {
    console.log(`DCX AI Bot-1 backend running on port ${env.port}`);
    console.log(`MongoDB: ${env.mongoUri.replace(/\/\/.*@/, "//***@")}`);
    console.log(`CoinDCX private API configured: ${Boolean(env.coindcx.apiKey && env.coindcx.apiSecret)}`);
    console.log(`DeepSeek configured: ${Boolean(env.deepseek.apiKey)} (${env.deepseek.model})`);
    console.log(`Live order execution enabled by server env: ${env.liveTradingEnabled}`);
  });

  const shutdown = async signal => {
    console.log(`Received ${signal}; shutting down...`);
    scheduler.stop();
    marketStream.stop();
    io.close();
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch(error => {
  console.error("FATAL STARTUP ERROR:", error.message);
  process.exit(1);
});
