
const https = require("https");
const axios = require("axios");

const { generateSignature } = require("./signer");

// Force IPv4 for this diagnostic test
const ipv4Agent = new https.Agent({
    family: 4,
    keepAlive: true
});

// CoinDCX API configuration
const BASE_URL = (
    process.env.COINDCX_BASE_URL || "https://api.coindcx.com"
).replace(/\/+$/, "");

// Authenticated POST request
const postAuthenticated = async (endpoint, requestBody) => {

    const apiKey = process.env.COINDCX_API_KEY;
    const apiSecret = process.env.COINDCX_API_SECRET;

    // Validate credentials
    if (!apiKey || !apiSecret) {
        throw new Error(
            "CoinDCX API credentials are missing from .env"
        );
    }

    // Validate endpoint
    if (
        typeof endpoint !== "string" ||
        !endpoint.startsWith("/") ||
        endpoint.startsWith("//")
    ) {
        throw new TypeError("Invalid CoinDCX API endpoint");
    }

    // Validate request body
    if (
        !requestBody ||
        typeof requestBody !== "object" ||
        Array.isArray(requestBody)
    ) {
        throw new TypeError("Request body must be an object");
    }

    // Serialize request body exactly once
    const payload = JSON.stringify(requestBody);

    // Generate HMAC-SHA256 signature
    const signature = generateSignature(
        payload,
        apiSecret
    );

    try {
        const response = await axios.post(
            `${BASE_URL}${endpoint}`,
            payload,
            {
                headers: {
                    "Content-Type": "application/json",
                    "X-AUTH-APIKEY": apiKey,
                    "X-AUTH-SIGNATURE": signature
                },

                // Preserve the exact signed JSON payload
                transformRequest: [(data) => data],

                // Force IPv4
                httpsAgent: ipv4Agent,

                timeout: 15000,

                maxRedirects: 0
            }
        );

        return response.data;

    } catch (error) {

        // Network diagnostics
        const socket =
            error.response?.request?.socket ||
            error.request?.socket;

        if (socket) {
            console.log("CoinDCX Connection:", {
                remoteFamily: socket.remoteFamily,
                remoteAddress: socket.remoteAddress
            });
        }

        // Exchange returned an HTTP error
        if (error.response) {
            const status = error.response.status;
            const data = error.response.data;

            throw new Error(
                `CoinDCX API error (${status}): ${JSON.stringify(data)}`
            );
        }

        // Request sent but no response received
        if (error.request) {
            throw new Error(
                `CoinDCX network error: ${error.message}`
            );
        }

        throw error;
    }
};

module.exports = {
    postAuthenticated
};
