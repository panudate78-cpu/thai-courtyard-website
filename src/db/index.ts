import fs from "node:fs";
import path from "node:path";
import { config as loadEnv } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// Next.js loads .env.local itself and does not override an existing DATABASE_URL.
// This fallback covers scripts and drizzle-kit. dotenv does not override either.
loadEnv({ path: path.resolve(process.cwd(), ".env.local") });
loadEnv();

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required. Add it to .env.local or the process environment.");
}

type UrlInfo = {
  present: true;
  host: string;
  port: string;
  database: string;
  user: string;
  neon: boolean;
};

function describeUrl(url: string): UrlInfo | { present: true; parseable: false } {
  try {
    const parsed = new URL(url);
    return {
      present: true,
      host: parsed.hostname,
      port: parsed.port || "5432",
      database: parsed.pathname.replace(/^\//, "") || "(none)",
      user: parsed.username || "(none)",
      neon: parsed.hostname.includes("neon.tech"),
    };
  } catch {
    return { present: true, parseable: false };
  }
}

function envFileTarget(fileName: string) {
  const filePath = path.resolve(process.cwd(), fileName);
  if (!fs.existsSync(filePath)) return { file: fileName, exists: false as const };
  const line = fs
    .readFileSync(filePath, "utf8")
    .split("\n")
    .find((entry) => entry.trim().startsWith("DATABASE_URL="));
  if (!line) return { file: fileName, exists: true as const, hasDatabaseUrl: false as const };
  const raw = line.slice(line.indexOf("=") + 1).trim().replace(/^['"]|['"]$/g, "");
  const described = describeUrl(raw);
  return { file: fileName, exists: true as const, hasDatabaseUrl: true as const, ...described };
}

const runtimeTarget = describeUrl(databaseUrl);
const localFileTarget = envFileTarget(".env.local");
const globalForLog = globalThis as typeof globalThis & { __thaiCourtyardDbLogged?: boolean };
if (!globalForLog.__thaiCourtyardDbLogged) {
  globalForLog.__thaiCourtyardDbLogged = true;
console.info("[db:startup] DATABASE_URL exists", {
  runtime: runtimeTarget,
  envLocal: localFileTarget,
  password: "redacted",
  sameHost:
    "host" in runtimeTarget &&
    "host" in localFileTarget &&
    runtimeTarget.host === localFileTarget.host &&
    runtimeTarget.database === localFileTarget.database,
});
if ("neon" in runtimeTarget && !runtimeTarget.neon) {
  console.info("[db:startup] DATABASE_URL is not a Neon host. Vercel should inject the Neon URL; .env.local is only for local development and must not override it.");
}
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
    // Vercel runs several lambda instances (~4). The pg defaults (max 10 + 10s
    // idle eviction) would open up to 40 connections across instances and keep
    // the Neon free-plan compute awake between requests. Keep each instance
    // small and let idle connections close quickly: low traffic on this site,
    // so a pool of 3 is ample and compute idles out faster.
    max: 3,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

// No startup query. A `select current_database()` on every cold start wakes the
// Neon compute for the sole purpose of logging — the first real query in a
// request already proves the connection works, so this fired nothing of value.

export const db = drizzle(pool);
