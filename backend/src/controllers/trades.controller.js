const { executeLiveOrder, reconcilePendingTpsl, getTradeHistory } = require("../services/trading/trading.service");
const { AppError } = require("../utils/errors");

async function history(req, res) {
  res.json({ success: true, data: await getTradeHistory({ page: req.query.page, limit: req.query.limit }) });
}

async function execute(req, res) {
  const result = await executeLiveOrder(req.body || {});
  res.status(201).json({ success: true, data: result });
}

async function reconcile(req, res) {
  const result = await reconcilePendingTpsl();
  res.json({ success: true, data: result });
}

async function performance(req, res) {
  const Trade = require("../models/Trade");
  const [all, closed] = await Promise.all([
    Trade.countDocuments(),
    Trade.find({ status: "closed" }).select("realizedPnl").lean()
  ]);
  const pnl = closed.reduce((sum, t) => sum + Number(t.realizedPnl || 0), 0);
  const wins = closed.filter(t => Number(t.realizedPnl || 0) > 0).length;
  res.json({
    success: true,
    data: {
      totalTrades: all,
      closedTrades: closed.length,
      realizedPnl: pnl,
      winRatePct: closed.length ? wins / closed.length * 100 : 0
    }
  });
}

module.exports = { history, execute, reconcile, performance };
