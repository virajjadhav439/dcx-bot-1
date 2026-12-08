const { postPrivate, getPrivateGet } = require("./client");
const { writeApiLog } = require("../../logging/apiLog.service");

async function getBalances() {
  const started = Date.now();
  try {
    const result = await postPrivate("/exchange/v1/users/balances", {
      timestamp: Date.now()
    });
    await writeApiLog({
      provider: "CoinDCX", action: "FETCH_BALANCES", success: true,
      httpStatus: result.status, durationMs: result.durationMs,
      message: "Balance endpoint responded successfully"
    });
    return result.data;
  } catch (error) {
    await writeApiLog({
      provider: "CoinDCX", action: "FETCH_BALANCES", success: false,
      httpStatus: error.status, durationMs: Date.now() - started,
      message: error.message
    });
    throw error;
  }
}

async function getFuturesWallets() {
  const started = Date.now();
  try {
    const result = await getPrivateGet("/exchange/v1/derivatives/futures/wallets", { timestamp: Date.now() });
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_FUTURES_WALLETS", success: true, httpStatus: result.status, durationMs: result.durationMs, message: "Fetched Futures wallet summary" });
    return result.data;
  } catch (error) {
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_FUTURES_WALLETS", success: false, httpStatus: error.status, durationMs: Date.now() - started, message: error.message });
    throw error;
  }
}

async function getUserInfo() {
  const started = Date.now();
  try {
    const result = await postPrivate("/exchange/v1/users/info", { timestamp: Date.now() });
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_USER_INFO", success: true, httpStatus: result.status, durationMs: result.durationMs, message: "Fetched account details" });
    return result.data;
  } catch (error) {
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_USER_INFO", success: false, httpStatus: error.status, durationMs: Date.now() - started, message: error.message });
    throw error;
  }
}

async function getOrders({ page = 1, size = 50, marginCurrency = "INR", status = "open" } = {}) {
  const started = Date.now();
  try {
    // CoinDCX Futures order-list documentation marks `side` as mandatory.
    // Fetch both sides so the one-position-at-a-time guard sees all open orders.
    const sides = await Promise.all(["buy", "sell"].map(async side => {
      const result = await postPrivate("/exchange/v1/derivatives/futures/orders", {
        timestamp: Date.now(),
        status,
        side,
        page: String(page),
        size: String(size),
        margin_currency_short_name: [marginCurrency]
      });
      return Array.isArray(result.data) ? result.data : [];
    }));
    const orders = sides.flat();
    await writeApiLog({
      provider: "CoinDCX", action: "FETCH_FUTURES_ORDERS", success: true,
      httpStatus: 200, durationMs: Date.now() - started,
      message: `Fetched ${orders.length} ${status} Futures orders across buy and sell sides`,
      metadata: { buyCount: sides[0].length, sellCount: sides[1].length }
    });
    return orders;
  } catch (error) {
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_FUTURES_ORDERS", success: false, httpStatus: error.status, durationMs: Date.now() - started, message: error.message });
    throw error;
  }
}

async function getPositions({ page = 1, size = 50, marginCurrency = "INR" } = {}) {
  const started = Date.now();
  try {
    const result = await postPrivate("/exchange/v1/derivatives/futures/positions", {
      timestamp: Date.now(), page: String(page), size: String(size), margin_currency_short_name: [marginCurrency]
    });
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_FUTURES_POSITIONS", success: true, httpStatus: result.status, durationMs: result.durationMs, message: "Fetched Futures positions" });
    return result.data;
  } catch (error) {
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_FUTURES_POSITIONS", success: false, httpStatus: error.status, durationMs: Date.now() - started, message: error.message });
    throw error;
  }
}

module.exports = { getBalances, getFuturesWallets, getUserInfo, getPositions, getOrders };
