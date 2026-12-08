const axios = require("axios");
const https = require("https");
const env = require("../../../config/env");
const { generateSignature } = require("./signer");
const { RollingWindowLimiter } = require("./rateLimiter");

const limiter = new RollingWindowLimiter({
  maxRps: env.coindcx.maxRps,
  maxRpm: env.coindcx.maxRpm
});

const httpsAgent = env.coindcx.forceIpv4 ? new https.Agent({ family: 4, keepAlive: true }) : undefined;

function safeErrorData(data) {
  if (typeof data === "string") return data.slice(0, 1000);
  if (!data || typeof data !== "object") return data;
  const clone = { ...data };
  delete clone.apiKey;
  delete clone.secret;
  delete clone.signature;
  return clone;
}

async function postPrivate(endpoint, body, options = {}) {
  if (!env.coindcx.apiKey || !env.coindcx.apiSecret) {
    const error = new Error("CoinDCX credentials are not configured in backend/.env");
    error.code = "COINDCX_CREDENTIALS_MISSING";
    throw error;
  }
  if (!endpoint.startsWith("/") || endpoint.startsWith("//")) throw new Error("Invalid CoinDCX endpoint");
  await limiter.acquire();

  const payload = JSON.stringify(body);
  const signature = generateSignature(payload, env.coindcx.apiSecret);
  const started = Date.now();

  try {
    const response = await axios.post(`${env.coindcx.baseUrl}${endpoint}`, payload, {
      headers: {
        "Content-Type": "application/json",
        "X-AUTH-APIKEY": env.coindcx.apiKey,
        "X-AUTH-SIGNATURE": signature
      },
      timeout: env.coindcx.timeoutMs,
      httpsAgent,
      transformRequest: [(data) => data],
      maxRedirects: 0,
      validateStatus: () => true
    });

    if (response.status < 200 || response.status >= 300) {
      const error = new Error(`CoinDCX HTTP ${response.status}: ${JSON.stringify(safeErrorData(response.data))}`);
      error.status = response.status;
      error.responseData = safeErrorData(response.data);
      error.durationMs = Date.now() - started;
      throw error;
    }
    return { data: response.data, status: response.status, durationMs: Date.now() - started };
  } catch (error) {
    if (error.response && !error.status) {
      error.status = error.response.status;
      error.responseData = safeErrorData(error.response.data);
    }
    error.durationMs = error.durationMs || Date.now() - started;
    throw error;
  }
}

async function getPrivateGet(endpoint, body) {
  if (!env.coindcx.apiKey || !env.coindcx.apiSecret) {
    const error = new Error("CoinDCX credentials are not configured in backend/.env");
    error.code = "COINDCX_CREDENTIALS_MISSING";
    throw error;
  }
  if (!endpoint.startsWith("/") || endpoint.startsWith("//")) throw new Error("Invalid CoinDCX endpoint");
  await limiter.acquire();
  const payload = JSON.stringify(body);
  const signature = generateSignature(payload, env.coindcx.apiSecret);
  const started = Date.now();
  try {
    const response = await axios.request({
      method: "GET",
      url: `${env.coindcx.baseUrl}${endpoint}`,
      data: payload,
      headers: {
        "Content-Type": "application/json",
        "X-AUTH-APIKEY": env.coindcx.apiKey,
        "X-AUTH-SIGNATURE": signature
      },
      timeout: env.coindcx.timeoutMs,
      httpsAgent,
      maxRedirects: 0,
      validateStatus: () => true
    });
    if (response.status < 200 || response.status >= 300) {
      const error = new Error(`CoinDCX HTTP ${response.status}: ${JSON.stringify(safeErrorData(response.data))}`);
      error.status = response.status;
      error.responseData = safeErrorData(response.data);
      throw error;
    }
    return { data: response.data, status: response.status, durationMs: Date.now() - started };
  } catch (error) {
    error.durationMs = error.durationMs || Date.now() - started;
    throw error;
  }
}

async function getPublic(path, params = {}) {
  await limiter.acquire();
  const started = Date.now();
  const url = `${env.coindcx.publicBaseUrl}${path}`;
  const response = await axios.get(url, {
    params,
    timeout: env.coindcx.timeoutMs,
    httpsAgent,
    validateStatus: () => true
  });
  if (response.status < 200 || response.status >= 300) {
    const error = new Error(`CoinDCX public API HTTP ${response.status}: ${JSON.stringify(safeErrorData(response.data))}`);
    error.status = response.status;
    error.responseData = safeErrorData(response.data);
    throw error;
  }
  return { data: response.data, status: response.status, durationMs: Date.now() - started };
}

async function getExchangePublic(path, params = {}) {
  await limiter.acquire();
  const started = Date.now();
  const response = await axios.get(`${env.coindcx.baseUrl}${path}`, {
    params,
    timeout: env.coindcx.timeoutMs,
    httpsAgent,
    validateStatus: () => true
  });
  if (response.status < 200 || response.status >= 300) {
    const error = new Error(`CoinDCX public API HTTP ${response.status}: ${JSON.stringify(safeErrorData(response.data))}`);
    error.status = response.status;
    error.responseData = safeErrorData(response.data);
    throw error;
  }
  return { data: response.data, status: response.status, durationMs: Date.now() - started };
}

module.exports = { postPrivate, getPrivateGet, getPublic, getExchangePublic, limiter };
