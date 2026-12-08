
const crypto = require("crypto");

/**
 * Generate CoinDCX HMAC-SHA256 signature.
 *
 * @param {string} payload - Exact JSON string sent to CoinDCX
 * @param {string} apiSecret - Your private API secret
 * @returns {string} Hexadecimal HMAC signature
 */
const generateSignature = (payload, apiSecret) => {
    if (typeof payload !== "string") {
        throw new TypeError("Payload must be a JSON string");
    }

    if (!apiSecret) {
        throw new Error("CoinDCX API secret is missing");
    }

    return crypto
        .createHmac("sha256", apiSecret)
        .update(payload, "utf8")
        .digest("hex");
};

module.exports = {
    generateSignature
};
