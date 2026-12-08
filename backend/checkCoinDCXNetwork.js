
const https = require("https");

async function checkRoute(family) {
    return new Promise((resolve) => {
        const request = https.get(
            "https://api.coindcx.com/",
            {
                family,
                timeout: 10000
            },
            (response) => {
                const socket = response.socket;

                console.log(`\nIPv${family} connection:`, {
                    status: response.statusCode,
                    remoteFamily: socket.remoteFamily,
                    localFamily: socket.localFamily
                });

                response.resume();
                resolve();
            }
        );

        request.on("error", (error) => {
            console.log(`IPv${family} connection failed:`, error.code);
            resolve();
        });

        request.on("timeout", () => {
            request.destroy(new Error("Connection timeout"));
        });
    });
}

async function main() {
    await checkRoute(4);
    await checkRoute(6);
}

main();
