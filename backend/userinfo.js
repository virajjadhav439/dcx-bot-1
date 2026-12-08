const request = require("request");

const baseurl = "https://api.coindcx.com";

// Replace the "B-BTC_USDT" with the desired market pair.
request.get(
  baseurl + "/market_data/orderbook?pair=B-BTC_USDT",
  function (error, response, body) {
    console.log(body);
  },
);