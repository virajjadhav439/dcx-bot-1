const axios = require("axios");
const crypto = require("crypto");
const env = require("../../config/env");
const NewsEvent = require("../../models/NewsEvent");
const { writeApiLog } = require("../logging/apiLog.service");

let cache = { fetchedAt: 0, events: [], source: "none", error: null };

function parseEventTime(value) {
  if (!value) return null;
  let date = new Date(value);
  if (!Number.isNaN(date.getTime())) return date;
  // Some calendar feeds provide "YYYY-MM-DD HH:mm" without an offset.
  const normalized = String(value).replace(" ", "T");
  date = new Date(`${normalized}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeEvent(item) {
  const eventTime = parseEventTime(item.date || item.time || item.datetime);
  const title = item.title || item.event || "Untitled event";
  const currency = String(item.country || item.currency || item.ccy || "").toUpperCase();
  const impact = String(item.impact || "Unknown");
  const stable = `${eventTime?.toISOString() || "no-time"}|${currency}|${title}`;
  return {
    eventKey: crypto.createHash("sha1").update(stable).digest("hex"),
    title,
    currency,
    impact,
    eventTime,
    actual: item.actual ?? null,
    forecast: item.forecast ?? null,
    previous: item.previous ?? null,
    sourceUpdatedAt: new Date()
  };
}

async function fetchCalendar({ force = false } = {}) {
  const age = Date.now() - cache.fetchedAt;
  if (!force && cache.fetchedAt && age < env.newsRefreshMinutes * 60_000) return cache;
  try {
    const response = await axios.get(env.forexFactoryFeedUrl, {
      timeout: 12000,
      headers: { "User-Agent": "DCX-AI-Bot/1.0 calendar-cache" }
    });
    if (!Array.isArray(response.data)) throw new Error("Forex Factory feed response was not a JSON array");
    const events = response.data.map(normalizeEvent).filter(e => e.eventTime);
    if (events.length) {
      await NewsEvent.bulkWrite(events.map(event => ({
        updateOne: { filter: { eventKey: event.eventKey }, update: { $set: event }, upsert: true }
      })));
    }
    cache = { fetchedAt: Date.now(), events, source: env.forexFactoryFeedUrl, error: null };
    await writeApiLog({
      provider: "ForexFactory", action: "FETCH_WEEKLY_CALENDAR", success: true,
      httpStatus: response.status, message: `Cached ${events.length} calendar events`
    });
    return cache;
  } catch (error) {
    const stored = await NewsEvent.find({ eventTime: { $gte: new Date(Date.now() - 24 * 60 * 60_000) } })
      .sort({ eventTime: 1 }).limit(500).lean().catch(() => []);
    cache = {
      fetchedAt: cache.fetchedAt,
      events: cache.events.length ? cache.events : stored,
      source: cache.events.length ? cache.source : "MongoDB cached feed",
      error: error.message
    };
    await writeApiLog({ provider: "ForexFactory", action: "FETCH_WEEKLY_CALENDAR", success: false, message: error.message });
    return cache;
  }
}

function getNewsBlackout(events, settings, pair, now = new Date()) {
  if (!settings.newsBlackoutEnabled) return { blocked: false, reason: "News blackout disabled", event: null };
  const currencies = new Set((settings.newsCurrencies || ["USD"]).map(v => String(v).toUpperCase()));
  if (String(pair).includes("USDT") || String(pair).includes("USD")) currencies.add("USD");
  const beforeMs = Number(settings.newsBlackoutBeforeMinutes ?? 5) * 60_000;
  const afterMs = Number(settings.newsBlackoutAfterMinutes ?? 5) * 60_000;
  const minimumImpact = settings.newsImpactMinimum || "High";
  const nowMs = now.getTime();
  const candidate = (events || []).find(event => {
    const impact = String(event.impact || "").toLowerCase();
    const impactMatch = minimumImpact.toLowerCase() === "high" ? impact === "high" :
      minimumImpact.toLowerCase() === "medium" ? ["high", "medium"].includes(impact) : true;
    const currencyMatch = !event.currency || currencies.has(String(event.currency).toUpperCase());
    const ts = new Date(event.eventTime).getTime();
    return impactMatch && currencyMatch && Number.isFinite(ts) && nowMs >= ts - beforeMs && nowMs <= ts + afterMs;
  });
  return candidate
    ? { blocked: true, reason: `News blackout: ${candidate.title} (${candidate.currency}, ${candidate.impact})`, event: candidate }
    : { blocked: false, reason: "No matching event in blackout window", event: null };
}

module.exports = { fetchCalendar, getNewsBlackout, normalizeEvent };
