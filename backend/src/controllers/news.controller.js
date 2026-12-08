const { fetchCalendar, getNewsBlackout } = require("../services/news/forexFactory.service");
const { getSettings } = require("../services/settings/settings.service");

async function calendar(req, res) {
  const result = await fetchCalendar({ force: req.query.refresh === "true" });
  const settings = await getSettings();
  const blackout = getNewsBlackout(result.events, settings, req.query.pair || settings.primaryPair);
  res.json({
    success: true,
    source: result.source,
    fetchedAt: result.fetchedAt ? new Date(result.fetchedAt).toISOString() : null,
    stale: !result.fetchedAt || Date.now() - result.fetchedAt > 10 * 60_000,
    error: result.error,
    blackout,
    data: result.events
  });
}

module.exports = { calendar };
