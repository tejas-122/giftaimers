require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const customerAuthRoutes = require("./routes/customerAuthRoutes");
const productRoutes = require("./routes/productRoutes");
const orderRoutes = require("./routes/orderRoutes");
const uploadRoutes = require("./routes/uploadRoutes");

const app = express();
app.disable("x-powered-by");
app.set("query parser", "simple");
// Set an exact proxy hop count only when the hosting network guarantees it.
if (/^[1-9]$/.test(process.env.TRUST_PROXY_HOPS || "")) app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));




app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(",").map(origin => origin.trim().replace(/\/+$/, "")).filter(Boolean) : ["http://localhost:5173"],
    credentials: false,
  })
);

app.use(morgan(":method :status :response-time ms"));

// Basic rate limiting to protect the API from abuse
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api", apiLimiter);
app.use(express.json({ limit: "256kb", inflate: false }));
app.use(require("./middleware/inputGuard").inputGuard);
app.use("/api", (req, res, next) => { res.set("Cache-Control", "no-store"); next(); });


app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "giftaimers-api", time: new Date().toISOString() });
});

// Await the shared connection before database-backed routes.
app.use("/api", async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error("Database connection unavailable");
    res.status(503).json({ message: "Service temporarily unavailable. Please retry." });
  }
});

app.use("/api/auth", authRoutes); // admin auth
app.use("/api/customers", customerAuthRoutes); // customer accounts
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/shipping", require("./routes/shippingRoutes"));
app.use("/api/upload", uploadRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Global error handler
app.use((err, req, res, next) => {
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ message: "Please choose an image smaller than 4 MB." });
  }
  if (err instanceof require("multer").MulterError) return res.status(400).json({ message: "Invalid file upload" });
  const status = [400, 413, 415, 429].includes(err.status) ? err.status : 500;
  console.error("Request failed:", err.name);
  res.status(status).json({ message: status === 500 ? "Server error" : "Invalid request" });
});

module.exports = app;
