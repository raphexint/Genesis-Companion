import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

const connectionString =
  process.env.SUPABASE_DB_URL?.startsWith("postgresql://")
    ? process.env.SUPABASE_DB_URL
    : "postgresql://postgres.dbojbbepsdkzfxjeppdz:lpxXe9UJGhrFxtE1@aws-0-eu-west-1.pooler.supabase.com:6543/postgres";

export const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false },
});
export const db = drizzle(pool, { schema });

export * from "./schema";
