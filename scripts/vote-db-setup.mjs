// Creates the vote tables and seeds one tally row per ballot option.
// Idempotent: never resets existing counts. Usage: npm run vote:db-setup
import { neon } from "@neondatabase/serverless";
import { getChoiceIds } from "../src/data/candidates.ts";
import { SCHEMA_SQL, SEED_CHOICE_SQL } from "../src/lib/vote/schema.ts";

const url = process.env.DATABASE_URL;
if (!url || url.startsWith("pglite://")) {
  console.error("Set DATABASE_URL to your Neon connection string (in .env.local or the shell).");
  process.exit(1);
}

const sql = neon(url);
for (const stmt of SCHEMA_SQL) await sql.query(stmt);
for (const id of getChoiceIds()) await sql.query(SEED_CHOICE_SQL, [id]);

const rows = await sql.query("SELECT choice_id FROM tallies ORDER BY choice_id");
const inDb = new Set(rows.map((r) => r.choice_id));
const onBallot = new Set(getChoiceIds());
console.log("Ballot options in DB:", [...inDb].join(", "));
const stale = [...inDb].filter((id) => !onBallot.has(id));
if (stale.length) console.warn("Warning: options in DB but no longer in candidates.ts:", stale.join(", "));
