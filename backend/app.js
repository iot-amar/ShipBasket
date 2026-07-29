const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");
const logger = require("morgan");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");
const { seedInitialData } = require("./config/store");

const authRouter = require("./routes/auth");
const outletsRouter = require("./routes/outlets");
const productsRouter = require("./routes/products");
const inventoryRouter = require("./routes/inventory");
const salesRouter = require("./routes/sales");
const alertsRouter = require("./routes/alerts");
const seedRouter = require("./routes/seed");
const studentsRouter = require("./routes/students");

const app = express();

// Connect DB & Trigger initial seed setup
connectDB().then(() => {
  seedInitialData();
});

app.use(cors());
app.use(logger("dev"));
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

// Helper to register routes for both /api/path and /path
const bindRoutes = (prefix) => {
  app.use(`${prefix}/auth`, authRouter);
  app.use(`${prefix}/outlets`, outletsRouter);
  app.use(`${prefix}/products`, productsRouter);
  app.use(`${prefix}/inventory`, inventoryRouter);
  app.use(`${prefix}/sales`, salesRouter);
  app.use(`${prefix}/alerts`, alertsRouter);
  app.use(`${prefix}/seed`, seedRouter);
  app.use(`${prefix}/students`, studentsRouter);
};

bindRoutes("/api");
bindRoutes("");

// Health check endpoint
app.get(["/api/health", "/health"], (req, res) => {
  res.json({ status: "OK", timestamp: new Date(), app: "Shipbasket Enterprise Multi-Branch Portal" });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({
    message: err.message || "Internal Server Error",
  });
});

module.exports = app;
