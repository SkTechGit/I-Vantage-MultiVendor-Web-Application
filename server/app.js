import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import cors from "cors";
import routes from "./src/routes/index.js";
import errorHandler from "./src/middlewares/error.middleware.js";
import { securityHeaders, noSqlSanitizer } from "./src/middlewares/security.middleware.js";
import { apiRateLimiter } from "./src/middlewares/rateLimit.middleware.js";

const app = express();
dotenv.config();

// Trust reverse proxy to extract real client IP cleanly (F-06)
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS || 1));

// Disable x-powered-by to prevent technology fingerprinting
app.disable("x-powered-by");

// Apply baseline security headers
app.use(securityHeaders);

const allowedOrigins = [
  process.env.CLIENT_URL,
  "https://i-vantage.in",
  "https://www.i-vantage.in",
  "http://i-vantage.in",
  "http://www.i-vantage.in",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3001",
  "http://localhost:5000",
  "http://127.0.0.1:5000",
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile native apps, curl, server-to-server)
      if (!origin) return callback(null, true);

      // Check explicitly configured allowed origins
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Allow any i-vantage.in domain / subdomain (e.g. i-vantage.in, www.i-vantage.in, admin.i-vantage.in)
      if (/^https?:\/\/([a-zA-Z0-9-]+\.)?i-vantage\.in(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }

      // Allow Vercel preview & Cloudflare/local tunnels ONLY in non-production (F-07)
      if (
        process.env.NODE_ENV !== "production" &&
        (/^https?:\/\/([a-zA-Z0-9-]+\.)?vercel\.app$/.test(origin) ||
          /^https?:\/\/.*\.trycloudflare\.com$/.test(origin) ||
          /^https?:\/\/.*\.loca\.lt$/.test(origin))
      ) {
        return callback(null, true);
      }

      // In local development, allow localhost, 127.0.0.1, and private LAN IPs
      if (
        process.env.NODE_ENV !== "production" &&
        (/^https?:\/\/localhost(:\d+)?$/.test(origin) ||
          /^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(origin) ||
          /^https?:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin) ||
          /^https?:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin) ||
          /^https?:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin))
      ) {
        return callback(null, true);
      }

      return callback(new Error(`Not allowed by CORS: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Accept",
      "x-portal",
      "X-Portal",
      "x-refresh-token",
      "X-Refresh-Token",
      "x-internal-service-key",
    ],
    optionsSuccessStatus: 200,
  }),
);
app.use(cookieParser());
// Enforce tight body cap (50kb) on public submission endpoints, 2mb default elsewhere (F-16)
const strictPublicJsonLimit = express.json({ limit: "50kb" });
app.use("/api/v1/marketplace-leads", strictPublicJsonLimit);
app.use("/api/v1/leads", strictPublicJsonLimit);
app.use("/api/v1/consultants/applications", strictPublicJsonLimit);
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(express.json({ limit: "2mb" }));

// Anti-NoSQL injection and prototype pollution sanitizer
app.use(noSqlSanitizer);

// Separate process liveness from dependency readiness for deployment monitors.
app.get("/health/live", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/health/ready", (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    database: ready ? "connected" : "disconnected",
  });
});

// General volumetric rate limiter (300 requests / min per IP)
app.use(apiRateLimiter(300, 60 * 1000));

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to I-Vantage Business Hub API",
  });
});

app.use("/api/v1", routes);
app.use(errorHandler);

export default app;
