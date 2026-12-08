const ApiCallLog = require("../../models/ApiCallLog");

async function writeApiLog(record) {
  try {
    await ApiCallLog.create({
      provider: record.provider || "Internal",
      action: record.action || "UNKNOWN",
      outcome: record.outcome || (record.success ? "SUCCESS" : "ERROR"),
      httpStatus: record.httpStatus,
      durationMs: record.durationMs,
      success: Boolean(record.success),
      message: String(record.message || "").slice(0, 500),
      metadata: record.metadata || {}
    });
  } catch (error) {
    console.warn("[API LOG] Could not persist API call log:", error.message);
  }
}

module.exports = { writeApiLog };
