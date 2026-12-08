const {
    getInrFuturesPositions
} = require("../services/coindcx/positions");

const fetchPositions = async (req, res) => {
    try {
        const page = Number(req.query.page || 1);
        const size = Number(req.query.size || 50);

        // Validate pagination
        if (
            !Number.isInteger(page) ||
            !Number.isInteger(size) ||
            page < 1 ||
            size < 1 ||
            size > 100
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters"
            });
        }

        const positions = await getInrFuturesPositions(page, size);

        return res.status(200).json({
            success: true,
            marginCurrency: "INR",
            data: positions
        });

    } catch (error) {
        console.error("CoinDCX Positions Error:", error.message);

        return res.status(502).json({
            success: false,
            message: "Unable to fetch CoinDCX positions",
            details: error.message
        });
    }
};

module.exports = {
    fetchPositions
};