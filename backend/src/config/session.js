import "dotenv/config";
import connectPgSimple from "connect-pg-simple";
import session from "express-session";
import pool from "./database.js";

const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret || sessionSecret.length < 32) {
  throw new Error("SESSION_SECRET wajib disetel dengan minimal 32 karakter.");
}

const isProduction = process.env.NODE_ENV === "production" ||
  (process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "development");
const configuredSameSite = process.env.SESSION_COOKIE_SAME_SITE?.toLowerCase();
const sameSite = configuredSameSite || (isProduction ? "none" : "lax");
if (!["lax", "strict", "none"].includes(sameSite)) {
  throw new Error("SESSION_COOKIE_SAME_SITE harus bernilai lax, strict, atau none.");
}
if (sameSite === "none" && !isProduction) {
  throw new Error("SESSION_COOKIE_SAME_SITE=none memerlukan HTTPS production.");
}
const sessionCookieName = "wctr.sid";
const sessionCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite,
  path: "/",
  maxAge: 8 * 60 * 60 * 1000,
};

const PostgresSessionStore = connectPgSimple(session);

export const clearSessionCookieOptions = {
  httpOnly: sessionCookieOptions.httpOnly,
  secure: sessionCookieOptions.secure,
  sameSite: sessionCookieOptions.sameSite,
  path: sessionCookieOptions.path,
};

export { sessionCookieName };

export const sessionMiddleware = session({
  name: sessionCookieName,
  store: new PostgresSessionStore({
    pool,
    tableName: "session",
    createTableIfMissing: false,
  }),
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: sessionCookieOptions,
});
