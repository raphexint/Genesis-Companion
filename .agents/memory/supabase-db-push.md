---
name: Supabase DB push gotcha
description: Why drizzle-kit push fails on this project and how to apply schema changes instead
---

# Supabase schema changes

`pnpm --filter @workspace/db run push` (drizzle-kit push) FAILS on this project — it hangs/errors at "Pulling schema from database". The `SUPABASE_DB_URL` secret is stored malformed, which is also why `lib/db/src/index.ts` carries a hardcoded pooled connection-string fallback (with `ssl: { rejectUnauthorized: false }`).

**How to apply DDL instead:** run raw SQL through a short Node script that reuses the same connection logic as `index.ts` (env `SUPABASE_DB_URL` if it starts with `postgresql://`, else the hardcoded pooler fallback, plus `ssl.rejectUnauthorized:false`). Place the script INSIDE `lib/db/` (not `/tmp`) so `pg` resolves, run with `node`, then delete it. Pattern: `CREATE TABLE IF NOT EXISTS ...`.

**Why:** drizzle-kit can't connect with the broken secret + Supabase pooler SSL requirements; prior columns (e.g. users.phone_verified) and the sms_delivery_reports table were both added this way. Still add/keep the Drizzle schema files so the app's typed queries work — just don't rely on `push` to create the tables.
