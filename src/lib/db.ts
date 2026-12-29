import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";

declare global {
  // eslint-disable-next-line no-var
  var __svPgPool: Pool | undefined;
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }
  const pool = new Pool({
    connectionString,
    max: process.env.VERCEL ? 5 : 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: { rejectUnauthorized: false },
  });
  try {
    attachDatabasePool(pool);
  } catch {
    // No-op outside Vercel runtime
  }
  return pool;
}

export function getPool(): Pool {
  if (!globalThis.__svPgPool) {
    globalThis.__svPgPool = createPool();
  }
  return globalThis.__svPgPool;
}
