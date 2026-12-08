
const { postAuthenticated } = require("./client");

const getInrFuturesPositions = async (page = 1, size = 50) => {
    const requestBody = {
        timestamp: Math.floor(Date.now()),
        page: String(page),
        size: String(size),
        margin_currency_short_name: ["INR"]
    };

    const positions = await postAuthenticated(
        "/exchange/v1/derivatives/futures/positions",
        requestBody
    );

    return positions;
};

module.exports = {
    getInrFuturesPositions
};
