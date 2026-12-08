
const BotLog = require("../models/BotLog");

// Create a new bot log
const createBotLog = async (req, res) => {
    try {
        const { level, category, message, metadata } = req.body;

        const newLog = await BotLog.create({
            level,
            category,
            message,
            metadata
        });

        res.status(201).json({
            success: true,
            message: "Bot log created successfully",
            data: newLog
        });

    } catch (error) {
        if (error.name === "ValidationError") {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        res.status(500).json({
            success: false,
            message: "Failed to create bot log"
        });
    }
};

// Get the latest bot logs
const getBotLogs = async (req, res) => {
    try {
        const logs = await BotLog.find()
            .sort({ createdAt: -1 })
            .limit(50)
            .lean();

        res.status(200).json({
            success: true,
            count: logs.length,
            data: logs
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch bot logs"
        });
    }
};

module.exports = {
    createBotLog,
    getBotLogs
};
