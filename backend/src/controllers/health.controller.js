const env = require("../config/env");
const mongoose = require("mongoose");

async function health(req, res) {
  res.json({
    success: true,
    service: "DCX AI Bot-1 API",
    timestamp: new Date().toISOString(),
    environment: env.nodeEnv,
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected"
  });
}

module.exports = { health };
