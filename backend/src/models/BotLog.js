
const mongoose = require("mongoose");

// Define the structure of a bot log
const botLogSchema = new mongoose.Schema(
    {
        level: {
            type: String,
            enum: ["INFO", "WARN", "ERROR"],
            default: "INFO"
        },

        category: {
            type: String,
            required: true,
            trim: true
        },

        message: {
            type: String,
            required: true,
            trim: true
        },

        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        }
    },
    {
        timestamps: true
    }
);

// Create and export the model
const BotLog = mongoose.model("BotLog", botLogSchema);

module.exports = BotLog;
