const express = require("express");

const router = express.Router();

const {
    fetchPositions
} = require("../controllers/positionsController");

router.get("/futures", fetchPositions);

module.exports = router;