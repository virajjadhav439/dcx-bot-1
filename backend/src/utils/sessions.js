function minutesOfDay(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date);
  const hour = Number(parts.find(p => p.type === "hour")?.value || 0);
  const minute = Number(parts.find(p => p.type === "minute")?.value || 0);
  return hour * 60 + minute;
}

function isWithinSession(current, start, end) {
  const parse = value => {
    const [hours, minutes] = String(value || "00:00").split(":").map(Number);
    return hours * 60 + minutes;
  };
  const startMin = parse(start);
  const endMin = parse(end);
  if (startMin === endMin) return false;
  return startMin < endMin
    ? current >= startMin && current < endMin
    : current >= startMin || current < endMin;
}

function getSessionContext(settings, now = new Date()) {
  const timezone = settings.timezone || "Asia/Kolkata";
  const localMinute = minutesOfDay(now, timezone);
  const sessions = [
    ["Asia", settings.asiaSession],
    ["London", settings.londonSession],
    ["New York", settings.newYorkSession]
  ];
  const activeSessions = sessions
    .filter(([, config]) => config && isWithinSession(localMinute, config.start, config.end))
    .map(([name]) => name);
  const label = activeSessions.length > 1 ? "Overlap" : activeSessions[0] || "Other";
  return {
    timezone,
    localTime: new Intl.DateTimeFormat("en-IN", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now),
    activeSessions,
    label,
    isOverlap: activeSessions.length > 1
  };
}

module.exports = { getSessionContext, isWithinSession };
