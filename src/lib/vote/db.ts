import type { PGlite } from "@electric-sql/pglite";
import { getChoiceIds } from "@/data/candidates";
import { isPgliteAllowed } from "./config";
import { SCHEMA_SQL, SEED_CHOICE_SQL } from "./schema";

/**
 * Minimal DB interface so the vote logic runs on Neon in production and on
 * an in-memory PGlite (real Postgres) in tests / local dev.
 *
 * DATABASE_URL:
 *   postgres://…        → Neon serverless driver
 *   pglite://memory     → in-memory PGlite (local dev / e2e only; resets on restart)
 */
export interface VoteDb {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

export { SCHEMA_SQL };

export async function ensureSchema(db: VoteDb, choiceIds: readonly string[]): Promise<void> {
  for (const stmt of SCHEMA_SQL) await db.query(stmt);
  for (const id of choiceIds) await db.query(SEED_CHOICE_SQL, [id]);
}

export function pgliteAdapter(pg: PGlite): VoteDb {
  return {
    async query<T>(text: string, params: unknown[] = []) {
      const res = await pg.query<T>(text, params as unknown[]);
      return res.rows;
    },
  };
}

const globalForDb = globalThis as unknown as { __voteDb?: Promise<VoteDb> };

async function createDb(): Promise<VoteDb> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  if (url.startsWith("pglite://")) {
    if (!isPgliteAllowed(process.env)) {
      throw new Error("pglite:// DATABASE_URL is for local development/testing only");
    }
    const { PGlite } = await import("@electric-sql/pglite");
    const db = pgliteAdapter(new PGlite());
    await ensureSchema(db, getChoiceIds());
    return db;
  }

  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  return {
    async query<T>(text: string, params: unknown[] = []) {
      return (await sql.query(text, params, { fetchOptions: { signal: AbortSignal.timeout(10_000) } })) as T[];
    },
  };
}

export function getDb(): Promise<VoteDb> {
  globalForDb.__voteDb ??= createDb().catch((err) => {
    globalForDb.__voteDb = undefined;
    throw err;
  });
  return globalForDb.__voteDb;
}
