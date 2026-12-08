
require("dotenv").config();

const {
    postAuthenticated
} = require("./src/services/coindcx/client");

const testAuthentication = async () => {
    try {
        const response = await postAuthenticated(
            "/exchange/v1/users/info",
            {
                timestamp: Math.floor(Date.now())
            }
        );

        console.log("AUTHENTICATION SUCCESSFUL!");

        console.log(
            "Response type:",
            Array.isArray(response) ? "Array" : typeof response
        );

        console.log(
            "Response fields:",
            Object.keys(response || {})
        );

    } catch (error) {
        console.error("AUTHENTICATION FAILED:");
        console.error(error.message);
    }
};

testAuthentication();
