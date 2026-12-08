// Prints the totals. Refuses while voting is open (watching tallies change during the
// vote can de-anonymise voters). Usage: npm run vote:results [-- --force]
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL;
if (!url || url.startsWith("pglite://")) {
  console.error("Set DATABASE_URL to your Neon connection string.");
  process.exit(1);
}

const closesAt = new Date(process.env.VOTE_CLOSES_AT ?? "");
const force = process.argv.includes("--force");
if (!force && !(closesAt.getTime() <= Date.now())) {
  console.error(
    `Voting has not closed yet (VOTE_CLOSES_AT=${process.env.VOTE_CLOSES_AT ?? "unset"}).\n` +
      "Results are only shown after closing, to protect ballot secrecy. Use --force to override.",
  );
  process.exit(1);
}

const sql = neon(url);
const tallies = await sql.query("SELECT choice_id, votes FROM tallies ORDER BY votes DESC, choice_id");
const [{ n }] = await sql.query("SELECT COUNT(*)::int AS n FROM voters");
const total = tallies.reduce((s, r) => s + r.votes, 0);

console.table(tallies.map((r) => ({ option: r.choice_id, votes: r.votes, share: total ? `${((100 * r.votes) / total).toFixed(1)}%` : "-" })));
console.log(`Voters: ${n} · Ballots counted: ${total}${n === total ? "" : "  ⚠ MISMATCH"}`);
