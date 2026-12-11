import type { PGlite } from "@electric-sql/pglite";
import { getChoiceIds } from "@/data/candidates";
import { isPgliteAllowed } from "./config";
import { REPLACE_MEMBERS_SQL, SCHEMA_SQL, SEED_CHOICE_SQL } from "./schema";
import { parseMembersCsv, type Member } from "./members";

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

/**
 * Replace the member list in a transaction. Only for single-connection DBs (PGlite):
 * over Neon's HTTP driver each query is its own request — the import script uses
 * `sql.transaction()` instead.
 */
export async function replaceMembers(db: VoteDb, members: readonly Member[]): Promise<void> {
  const cols = [
    members.map((m) => m.email),
    members.map((m) => m.first_name),
    members.map((m) => m.last_name),
    members.map((m) => m.year),
    members.map((m) => m.birthdate),
  ];
  await db.query("BEGIN");
  try {
    await db.query(REPLACE_MEMBERS_SQL[0]);
    await db.query(REPLACE_MEMBERS_SQL[1], cols);
    await db.query("COMMIT");
  } catch (err) {
    await db.query("ROLLBACK");
    throw err;
  }
}

/** Local dev only: fill the in-memory DB from the git-ignored data/members.csv, if present. */
async function loadLocalMembers(db: VoteDb): Promise<void> {
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  let text: string;
  try {
    text = await readFile(join(process.cwd(), "data", "members.csv"), "utf8");
  } catch {
    return;
  }
  const { members, errors } = parseMembersCsv(text);
  if (errors.length) console.warn(`[vote] data/members.csv: ${errors.length} invalid row(s) skipped`);
  await replaceMembers(db, members);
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
    await loadLocalMembers(db);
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
