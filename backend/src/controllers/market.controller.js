const market = require("../services/exchange/coindcx/market.service");
const { runAnalysis } = require("../services/market/analysis.service");
const { getSettings } = require("../services/settings/settings.service");
const { AppError } = require("../utils/errors");

async function candles(req, res) {
  const pair = String(req.query.pair || (await getSettings()).primaryPair);
  const timeframe = String(req.query.timeframe || "1m");
  const limit = Number(req.query.limit || 300);
  if (!Number.isInteger(limit) || limit < 20 || limit > 1000) throw new AppError("limit must be between 20 and 1000", 400, "INVALID_LIMIT");
  const data = await market.getCandles(pair, timeframe, limit);
  res.json({ success: true, pair, timeframe, count: data.length, data });
}

async function orderBook(req, res) {
  const pair = String(req.query.pair || (await getSettings()).primaryPair);
  const data = await market.getOrderBook(pair, req.query.depth || 50);
  res.json({ success: true, pair, data });
}

async function instruments(req, res) {
  const marginCurrency = String(req.query.marginCurrency || (await getSettings()).marginCurrency);
  const data = await market.getActiveInstruments(marginCurrency);
  res.json({ success: true, marginCurrency, data });
}

async function instrument(req, res) {
  const marginCurrency = String(req.query.marginCurrency || (await getSettings()).marginCurrency);
  const data = await market.getInstrumentDetails(req.params.pair, marginCurrency);
  res.json({ success: true, data });
}

async function analysisSnapshot(req, res) {
  const result = await runAnalysis({ pair: req.query.pair });
  res.json({ success: true, data: result });
}

module.exports = { candles, orderBook, instruments, instrument, analysisSnapshot };
