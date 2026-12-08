const env = require("../config/env");
const { AppError } = require("../utils/errors");

module.exports = function adminAuth(req, res, next) {
  // A token is optional in local development. Set DASHBOARD_ADMIN_TOKEN in VPS production.
  if (!env.dashboardAdminToken) {
    if (env.nodeEnv === "production") {
      return next(new AppError("DASHBOARD_ADMIN_TOKEN must be configured in production", 503, "ADMIN_AUTH_NOT_CONFIGURED"));
    }
    return next();
  }
  const provided = req.header("x-dashboard-token");
  if (!provided || provided !== env.dashboardAdminToken) {
    return next(new AppError("Dashboard authentication required", 401, "DASHBOARD_AUTH_REQUIRED"));
  }
  next();
};
