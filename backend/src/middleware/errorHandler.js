module.exports = function errorHandler(err, req, res, next) {
  const status = err.statusCode || 500;
  const body = {
    success: false,
    error: {
      code: err.code || "INTERNAL_ERROR",
      message: status >= 500 && process.env.NODE_ENV === "production"
        ? "An internal error occurred"
        : err.message || "An internal error occurred"
    }
  };
  if (err.details && process.env.NODE_ENV !== "production") body.error.details = err.details;
  if (status >= 500) console.error("[API ERROR]", err.message);
  res.status(status).json(body);
};
