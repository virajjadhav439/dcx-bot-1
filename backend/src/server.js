
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");
const botLogRoutes = require("./routes/botLogRoutes");
const positionsRoutes = require("./routes/positionsRoutes");

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/logs", botLogRoutes);
app.use("/api/coindcx", positionsRoutes);

app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "DCX AI Bot-1 Backend is running!"
    });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    await connectDB();

    app.listen(PORT, () => {
        console.log(`DCX AI Bot-1 running on port ${PORT}`);
    });
};

startServer();
