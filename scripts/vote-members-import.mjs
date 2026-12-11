// Loads the member list (cotisants) into Neon, replacing the previous one in one transaction.
// Usage: npm run vote:members-import [-- path/to/members.csv]   (default: data/members.csv)
// Columns: email,first_name,last_name,year,birthdate (YYYY-MM-DD or empty); extra columns are ignored.
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { parseMembersCsv } from "../src/lib/vote/members.ts";
import { REPLACE_MEMBERS_SQL, SCHEMA_SQL } from "../src/lib/vote/schema.ts";

const url = process.env.DATABASE_URL;
if (!url || url.startsWith("pglite://")) {
  console.error("Set DATABASE_URL to your Neon connection string (in .env.local or the shell).");
  process.exit(1);
}

const file = process.argv.slice(2).find((a) => !a.startsWith("-")) ?? "data/members.csv";
const { members, errors } = parseMembersCsv(readFileSync(file, "utf8"));
if (errors.length) {
  console.error(`${file}: ${errors.length} problem(s) — nothing imported:`);
  for (const e of errors) console.error("  " + e);
  process.exit(1);
}
if (!members.length) {
  console.error(`${file}: no members found — nothing imported.`);
  process.exit(1);
}

const sql = neon(url);
for (const stmt of SCHEMA_SQL) await sql.query(stmt);
const cols = ["email", "first_name", "last_name", "year", "birthdate"].map((c) => members.map((m) => m[c]));
await sql.transaction([sql.query(REPLACE_MEMBERS_SQL[0]), sql.query(REPLACE_MEMBERS_SQL[1], cols)]);

const rows = await sql.query("SELECT year, COUNT(*)::int AS n FROM members GROUP BY year ORDER BY year");
console.log(`Imported ${members.length} members from ${file}:`, rows.map((r) => `${r.year}: ${r.n}`).join(", "));
