
require("dotenv").config();

const request = require("request");
const crypto = require("crypto");

const baseurl = "https://api.coindcx.com";

const timeStamp = Math.floor(Date.now());

const key = process.env.COINDCX_API_KEY;
const secret = process.env.COINDCX_API_SECRET;

const body = {
    timestamp: timeStamp
};

const payload = Buffer
    .from(JSON.stringify(body))
    .toString();

const signature = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");

const options = {
    url: baseurl + "/exchange/v1/users/balances",
    headers: {
        "X-AUTH-APIKEY": key,
        "X-AUTH-SIGNATURE": signature
    },
    json: true,
    body: body
};

request.post(options, (error, response, data) => {
    if (error) {
        console.error("Network error:", error.message);
        return;
    }

    console.log("HTTP Status:", response.statusCode);

    if (response.statusCode >= 200 &&
        response.statusCode < 300) {
        console.log("AUTHENTICATION SUCCESSFUL!");
        console.log(
            "Balance records:",
            Array.isArray(data) ? data.length : "Unexpected response"
        );
    } else {
        console.log("CoinDCX response:", data);
    }
});
