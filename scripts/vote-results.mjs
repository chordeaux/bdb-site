// Prints the totals. Refuses while voting is open (watching tallies change during the
// vote can de-anonymise voters).
// Usage: npm run vote:results [-- --save] [-- --force]
//   --save   also writes data/results/results-<time>.json and .csv (git-ignored)
//   --force  show/save even before VOTE_CLOSES_AT (testing only)
import { neon } from "@neondatabase/serverless";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const url = process.env.DATABASE_URL;
if (!url || url.startsWith("pglite://")) {
  console.error("Set DATABASE_URL to your Neon connection string.");
  process.exit(1);
}

const closesAt = new Date(process.env.VOTE_CLOSES_AT ?? "");
const force = process.argv.includes("--force");
const save = process.argv.includes("--save");
const closed = closesAt.getTime() <= Date.now();
if (!force && !closed) {
  console.error(
    `Voting has not closed yet (VOTE_CLOSES_AT=${process.env.VOTE_CLOSES_AT ?? "unset"}).\n` +
      "Results are only shown after closing, to protect ballot secrecy. Use --force to override.",
  );
  process.exit(1);
}

const sql = neon(url);
const tallies = await sql.query("SELECT choice_id, votes FROM tallies ORDER BY votes DESC, choice_id");
const [{ n: voters }] = await sql.query("SELECT COUNT(*)::int AS n FROM voters");
const [{ n: members }] = await sql.query("SELECT COUNT(*)::int AS n FROM members");
const ballots = tallies.reduce((s, r) => s + r.votes, 0);
const share = (v) => (ballots ? Number(((100 * v) / ballots).toFixed(1)) : 0);

console.table(tallies.map((r) => ({ option: r.choice_id, votes: r.votes, share: ballots ? `${share(r.votes)}%` : "-" })));
console.log(
  `Voters: ${voters} / ${members} members · Ballots counted: ${ballots}${voters === ballots ? "" : "  ⚠ MISMATCH"}`,
);

if (save) {
  const savedAt = new Date();
  const stamp = savedAt.toISOString().replace(/[:.]/g, "-");
  const dir = path.join(process.cwd(), "data", "results");
  mkdirSync(dir, { recursive: true });
  const report = {
    savedAt: savedAt.toISOString(),
    opensAt: process.env.VOTE_OPENS_AT ?? null,
    closesAt: process.env.VOTE_CLOSES_AT ?? null,
    final: closed,
    members,
    voters,
    ballots,
    consistent: voters === ballots,
    results: tallies.map((r) => ({ option: r.choice_id, votes: r.votes, percent: share(r.votes) })),
  };
  const base = path.join(dir, `results-${stamp}`);
  writeFileSync(`${base}.json`, JSON.stringify(report, null, 2) + "\n");
  writeFileSync(
    `${base}.csv`,
    ["option,votes,percent", ...report.results.map((r) => `${r.option},${r.votes},${r.percent}`)].join("\n") + "\n",
  );
  console.log(`Saved ${path.relative(process.cwd(), base)}.json and .csv${closed ? "" : "  (NOT final: voting hasn't closed)"}`);
}
