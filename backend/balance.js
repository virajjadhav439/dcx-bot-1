const request = require("request");
const crypto = require("crypto");

const baseurl = "https://api.coindcx.com";

const timeStamp = Math.floor(Date.now());
// To check if the timestamp is correct
console.log(timeStamp);

// Place your API key and secret below. You can generate it from the website.
const key = "4d56f83dab0656d2ad1521e66678fe5ee59cfc8ae70635a8";
const secret = "f4d4042c0072a283cc1032a9136de9b47a314665e40f4601e318c95fc18a4fda";

const body = {
  timestamp: timeStamp,
};

const payload = new Buffer(JSON.stringify(body)).toString();
const signature = crypto
  .createHmac("sha256", secret)
  .update(payload)
  .digest("hex");

const options = {
  url: baseurl + "/exchange/v1/users/balances",
  headers: {
    "X-AUTH-APIKEY": key,
    "X-AUTH-SIGNATURE": signature,
  },
  json: true,
  body: body,
};

request.post(options, function (error, response, body) {
  console.log(body);
});