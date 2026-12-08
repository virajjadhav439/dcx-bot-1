
require("dotenv").config();

const {
    postAuthenticated
} = require("./src/services/coindcx/client");

async function testBalance() {
    try {
        const result = await postAuthenticated(
            "/exchange/v1/users/balances",
            {
                timestamp: Math.floor(Date.now())
            }
        );

        console.log("AUTHENTICATED REQUEST SUCCESSFUL!");

        console.log("Response is array:", Array.isArray(result));

        if (Array.isArray(result)) {
            console.log("Balance records:", result.length);

            if (result.length > 0) {
                console.log(
                    "Available fields:",
                    Object.keys(result[0])
                );
            }
        }

    } catch (error) {
        const socket = error.response?.request?.socket ||error.request?.socket;

console.log("CoinDCX Network Diagnostics:", {
    remoteAddress: socket?.remoteAddress,
    remoteFamily: socket?.remoteFamily,
    localAddress: socket?.localAddress,
    localFamily: socket?.localFamily
});
        console.error("AUTHENTICATION FAILED:");
        console.error(error.message);
    }
}

testBalance();
