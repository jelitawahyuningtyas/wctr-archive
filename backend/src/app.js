import express from "express";
import pool from "./config/database.js";
import { sessionMiddleware } from "./config/session.js";
import authRoutes from "./routes/authRoutes.js";
import documentRoutes from "./routes/documentRoutes.js";
import teamRoutes from "./routes/teamRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";

const app = express();

// Local Vite and Express use different ports, so allow the configured frontend
// origin and cookies before the session middleware runs.
const frontendOrigin = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
const frontendOrigins = new Set([frontendOrigin]);
const configuredFrontendUrl = new URL(frontendOrigin);

// localhost and 127.0.0.1 are separate browser origins, even when they point
// to the same local Vite server. Allow the matching loopback alias in dev.
if (configuredFrontendUrl.hostname === "localhost") {
  configuredFrontendUrl.hostname = "127.0.0.1";
  frontendOrigins.add(configuredFrontendUrl.origin);
} else if (configuredFrontendUrl.hostname === "127.0.0.1") {
  configuredFrontendUrl.hostname = "localhost";
  frontendOrigins.add(configuredFrontendUrl.origin);
}

app.use((request, response, next) => {
  const requestOrigin = request.headers.origin;
  if (frontendOrigins.has(requestOrigin)) {
    response.setHeader("Access-Control-Allow-Origin", requestOrigin);
    response.setHeader("Access-Control-Allow-Credentials", "true");
    response.setHeader("Vary", "Origin");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    response.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  }
  if (request.method === "OPTIONS") return response.sendStatus(204);
  return next();
});

app.use(express.json());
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
