const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const adminAuth = require("../middleware/adminAuth");

const health = require("../controllers/health.controller");
const settings = require("../controllers/settings.controller");
const market = require("../controllers/market.controller");
const account = require("../controllers/account.controller");
const ai = require("../controllers/ai.controller");
const news = require("../controllers/news.controller");
const trades = require("../controllers/trades.controller");
const diagnostics = require("../controllers/diagnostics.controller");
const system = require("../controllers/system.controller");

const router = express.Router();

router.get("/health", asyncHandler(health.health));
router.get("/dashboard", asyncHandler(system.dashboard));
router.get("/logs", asyncHandler(system.apiLogs));

router.get("/settings", asyncHandler(settings.readSettings));
router.put("/settings", adminAuth, asyncHandler(settings.updateSettings));
router.get("/settings/history", asyncHandler(settings.history));

router.get("/market/instruments", asyncHandler(market.instruments));
router.get("/market/instrument/:pair", asyncHandler(market.instrument));
router.get("/market/candles", asyncHandler(market.candles));
router.get("/market/orderbook", asyncHandler(market.orderBook));
router.get("/market/snapshot", asyncHandler(market.analysisSnapshot));

router.get("/account/overview", asyncHandler(account.overview));
router.get("/account/positions", asyncHandler(account.positions));

router.post("/ai/analyze", adminAuth, asyncHandler(ai.analyze));
router.get("/ai/history", asyncHandler(ai.recent));

router.get("/news/calendar", asyncHandler(news.calendar));

router.get("/trades", asyncHandler(trades.history));
router.get("/trades/performance", asyncHandler(trades.performance));
router.post("/trades/execute", adminAuth, asyncHandler(trades.execute));
router.post("/trades/reconcile", adminAuth, asyncHandler(trades.reconcile));

router.post("/diagnostics/integrations", adminAuth, asyncHandler(diagnostics.integrations));

module.exports = router;
