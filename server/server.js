import app from "./app.js";
import connectDB from "./src/config/db.js";
import env from "./src/config/env.config.js";
import mongoose from "mongoose";
import { runSlaMonitor } from "./src/jobs/slaMonitor.js";
import { runConsultantReconciliation } from "./src/jobs/consultantReconciliation.js";
import dotenv from "dotenv";

dotenv.config();

function startSlaMonitoring() {
  const run = () => {
    runSlaMonitor().catch((error) => {
      console.error("[SlaMonitor] Scheduled run failed:", error.message);
    });
  };
  run();
  const interval = setInterval(run, 60_000);
  if (interval.unref) interval.unref();
}

function startConsultantReconciliation() {
  const run = () => {
    runConsultantReconciliation().catch((error) => {
      console.error("[ConsultantReconciliation] Scheduled run failed:", error.message);
    });
  };
  const nextRun = new Date();
  nextRun.setUTCHours(2, 0, 0, 0);
  if (nextRun <= new Date()) nextRun.setUTCDate(nextRun.getUTCDate() + 1);
  const initial = setTimeout(() => {
    run();
    const interval = setInterval(run, 24 * 60 * 60 * 1000);
    if (interval.unref) interval.unref();
  }, nextRun.getTime() - Date.now());
  if (initial.unref) initial.unref();
}

connectDB()
  .then(() => {
    if (mongoose.connection.readyState !== 1) {
      throw new Error("MongoDB connection is not ready; refusing to start the API server.");
    }
    startSlaMonitoring();
    startConsultantReconciliation();
    startServer();
  })
  .catch((error) => {
    console.error("[Startup] Database initialization failed; API server not started:", error.message);
    process.exit(1);
  });

const PORT = env.port || 5000;

const startServer = () => {
  try {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server is running on port ${PORT} (0.0.0.0)`);
    });
  } catch (err) {
    console.error("Error starting the server:", err);
    process.exit(1); // Exit the process with an error code
  }
};

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception thrown:", error);
});
