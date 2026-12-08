const axios = require("axios");

async function checkOutboundIp() {
    try {
        const response = await axios.get(
            "https://api.ipify.org?format=json"
        );

        console.log("Node.js outbound public IP:");
        console.log(response.data.ip);

        console.log(
            "Local system time:",
            new Date().toISOString()
        );

    } catch (error) {
        console.error("Network check failed:", error.message);
    }
}

checkOutboundIp();