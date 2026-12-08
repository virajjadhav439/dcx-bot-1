const crypto = require("crypto");

function generateSignature(payload, apiSecret) {
  if (typeof payload !== "string") throw new TypeError("Payload must be a JSON string");
  if (!apiSecret || typeof apiSecret !== "string") throw new Error("CoinDCX API secret is missing");
  return crypto.createHmac("sha256", apiSecret).update(payload, "utf8").digest("hex");
}

module.exports = { generateSignature };
