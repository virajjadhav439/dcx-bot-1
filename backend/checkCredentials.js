
require("dotenv").config();

const key = process.env.COINDCX_API_KEY || "";
const secret = process.env.COINDCX_API_SECRET || "";

console.log("CoinDCX Credential Diagnostics:");

console.log({
    apiKeyLoaded: Boolean(key),
    apiSecretLoaded: Boolean(secret),

    apiKeyLength: key.length,
    apiSecretLength: secret.length,

    apiKeyHasWhitespace: key !== key.trim(),
    apiSecretHasWhitespace: secret !== secret.trim(),

    baseURL: process.env.COINDCX_BASE_URL
});
