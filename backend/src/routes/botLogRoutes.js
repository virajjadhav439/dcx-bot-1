
const express = require("express");

const router = express.Router();

const {
    createBotLog,
    getBotLogs
} = require("../controllers/botLogController");

// POST: Create a log
router.post("/", createBotLog);

// GET: Fetch logs
router.get("/", getBotLogs);

module.exports = router;
