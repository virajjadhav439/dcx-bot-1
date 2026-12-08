const account = require("../services/exchange/coindcx/account.service");
const { getPositions } = account;
const { writeApiLog } = require("../services/logging/apiLog.service");

async function overview(req, res) {
  const started = Date.now();
  const results = await Promise.allSettled([
    account.getBalances(),
    account.getFuturesWallets(),
    account.getPositions({ page: 1, size: 50, marginCurrency: req.query.marginCurrency || "INR" })
  ]);
  const [spot, futures, positions] = results;
  const data = {
    spotBalances: spot.status === "fulfilled" ? spot.value : null,
    futuresWallets: futures.status === "fulfilled" ? futures.value : null,
    positions: positions.status === "fulfilled" ? positions.value : null,
    errors: {
      spot: spot.status === "rejected" ? spot.reason.message : null,
      futures: futures.status === "rejected" ? futures.reason.message : null,
      positions: positions.status === "rejected" ? positions.reason.message : null
    },
    connected: results.every(r => r.status === "fulfilled"),
    fetchedAt: new Date().toISOString()
  };
  await writeApiLog({
    provider: "CoinDCX", action: "ACCOUNT_OVERVIEW",
    success: data.connected, durationMs: Date.now() - started,
    message: data.connected ? "Account overview refreshed" : "One or more account endpoints failed",
    metadata: { spot: spot.status, futures: futures.status, positions: positions.status }
  });
  res.json({ success: true, data });
}

async function positions(req, res) {
  const data = await getPositions({
    page: req.query.page || 1,
    size: req.query.size || 50,
    marginCurrency: req.query.marginCurrency || "INR"
  });
  res.json({ success: true, data });
}

module.exports = { overview, positions };
