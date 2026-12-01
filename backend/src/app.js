import express from "express";
import pool from "./config/database.js";
import { sessionMiddleware } from "./config/session.js";
import authRoutes from "./routes/authRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import teamRoutes from "./routes/teamRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import storageCleanupRoutes from "./routes/storageCleanupRoutes.js";

const app = express();
const isProduction = process.env.NODE_ENV === "production" ||
  (process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "development");
if (isProduction) app.set("trust proxy", 1);

// Local Vite and Express use different ports, so allow the configured frontend
// origin and cookies before the session middleware runs.
const configuredOrigins = process.env.FRONTEND_ORIGINS || process.env.FRONTEND_ORIGIN ||
  (isProduction ? "" : "http://localhost:5173");
if (isProduction && !configuredOrigins) {
  throw new Error("FRONTEND_ORIGIN atau FRONTEND_ORIGINS wajib dikonfigurasi di production.");
}
const frontendOrigins = new Set(configuredOrigins.split(",").map((value) => {
  const parsed = new URL(value.trim());
  if (parsed.origin !== value.trim().replace(/\/$/, "")) {
    throw new Error("FRONTEND_ORIGINS hanya menerima origin tanpa path.");
  }
  if (isProduction && parsed.protocol !== "https:") {
    throw new Error("FRONTEND_ORIGINS production harus menggunakan HTTPS.");
  }
  return parsed.origin;
}).filter(Boolean));

if (!isProduction) {
  for (const origin of [...frontendOrigins]) {
    const parsed = new URL(origin);
    if (parsed.hostname === "localhost") {
      parsed.hostname = "127.0.0.1";
      frontendOrigins.add(parsed.origin);
    } else if (parsed.hostname === "127.0.0.1") {
      parsed.hostname = "localhost";
      frontendOrigins.add(parsed.origin);
    }
  }
}

app.use((request, response, next) => {
  const requestOrigin = request.headers.origin;
  if (frontendOrigins.has(requestOrigin)) {
    response.setHeader("Access-Control-Allow-Origin", requestOrigin);
    response.setHeader("Access-Control-Allow-Credentials", "true");
    response.setHeader("Vary", "Origin");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Requested-With");
    response.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  }
  if (request.method === "OPTIONS") return response.sendStatus(204);
  return next();
});

// Browser state-changing requests must originate from the configured SPA.
// Requests without Origin remain available to non-browser clients and tests.
app.use((request, response, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    const origin = request.headers.origin;
    if (origin && !frontendOrigins.has(origin)) {
      return response.status(403).json({ status: "error", message: "Origin permintaan tidak diizinkan." });
    }
    if (origin === "null") {
      return response.status(403).json({ status: "error", message: "Origin permintaan tidak diizinkan." });
    }
  }
  return next();
});

app.use(express.json());
// Cron endpoint is mounted before session middleware; it authenticates with a
// server-side bearer secret and does not depend on a browser session.
app.use("/api/internal", storageCleanupRoutes);
app.use(sessionMiddleware);

app.get("/api/health", (request, response) => {
  response.status(200).json({
    status: "ok",
    message: "WCTR Archive API berjalan",
  });
});

app.get("/api/health/db", async (request, response) => {
  try {
    const result = await pool.query("SELECT current_database() AS database");

    response.status(200).json({
      status: "ok",
      message: "Database WCTR Archive terhubung",
      database: result.rows[0].database,
    });
  } catch (error) {
    console.error("Database connection error:", error);

    response.status(503).json({
      status: "error",
      message: "Database WCTR Archive belum terhubung.",
    });
  }
});

app.use("/api", teamRoutes); // endpoint tim dan jenis dokumen
app.use("/api/auth", authRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/dashboard", dashboardRoutes);

export default app;
