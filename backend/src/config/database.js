import "dotenv/config";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;

const isVercelHosted = process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "development";
const isProduction = process.env.NODE_ENV === "production" || isVercelHosted;
let poolOptions;

if (isProduction) {
    const poolerUrl = process.env.SUPABASE_DB_POOLER_URL;
    if (!poolerUrl) {
        throw new Error("SUPABASE_DB_POOLER_URL wajib dikonfigurasi di production.");
    }
    const parsedPoolerUrl = new URL(poolerUrl);
    if (
        !["postgres:", "postgresql:"].includes(parsedPoolerUrl.protocol) ||
        !parsedPoolerUrl.hostname.endsWith(".pooler.supabase.com") ||
        parsedPoolerUrl.port !== "6543"
    ) {
        throw new Error("Production harus memakai Supabase Transaction Pooler (host pooler.supabase.com, port 6543).");
    }
    // Prevent pg-connection-string from rebuilding and overriding the explicit
    // TLS options below from SSL-related URL parameters.
    for (const parameter of ["sslmode", "sslrootcert", "sslcert", "sslkey"]) {
        parsedPoolerUrl.searchParams.delete(parameter);
    }
    const productionCa = readFileSync(
        fileURLToPath(new URL("../../certs/prod-ca-2021.crt", import.meta.url)),
        "utf8",
    );

    poolOptions = {
        connectionString: parsedPoolerUrl.toString(),
        ssl: { rejectUnauthorized: true, ca: productionCa },
        max: 1,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 8_000,
        allowExitOnIdle: true,
    };
} else {
    // Local development and tests keep using the existing DB_* configuration.
    poolOptions = {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        max: Number(process.env.DB_POOL_MAX || 10),
        ...(process.env.DB_SSL === "true" ? { ssl: { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false" } } : {}),
    };
}

const pool = new Pool(poolOptions);

export default pool;
