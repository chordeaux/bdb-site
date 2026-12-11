// Clears all votes (voters + tallies back to 0). Keeps members and ballot options.
// Meant for wiping test votes BEFORE the election. Asks you to type "reset" to confirm.
// Usage: npm run vote:reset [-- --force]
//   Refuses once VOTE_OPENS_AT has passed, unless --force
//   (e.g. when testing with a voting window set around today).
import { neon } from "@neondatabase/serverless";
import { createInterface } from "node:readline/promises";

const url = process.env.DATABASE_URL;
if (!url || url.startsWith("pglite://")) {
  console.error("Set DATABASE_URL to your Neon connection string (pglite resets on restart anyway).");
  process.exit(1);
}

const opensAt = new Date(process.env.VOTE_OPENS_AT ?? "");
const force = process.argv.includes("--force");
if (!force && opensAt.getTime() <= Date.now()) {
  console.error(
    `Voting has already opened (VOTE_OPENS_AT=${process.env.VOTE_OPENS_AT}): resetting now would delete real votes.\n` +
      "If these are only test votes, run: npm run vote:reset -- --force\n" +
      "After a real election, save the results first: npm run vote:results -- --save",
  );
  process.exit(1);
}

const sql = neon(url);
const [{ n: voters }] = await sql.query("SELECT COUNT(*)::int AS n FROM voters");
const [{ n: ballots }] = await sql.query("SELECT COALESCE(SUM(votes), 0)::int AS n FROM tallies");
console.log(`This deletes ${voters} voter record(s) and ${ballots} ballot(s) from ${new URL(url).host}. There is no undo.`);

const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question('Type "reset" to continue: ');
rl.close();
if (answer.trim() !== "reset") {
  console.log("Cancelled, nothing changed.");
  process.exit(0);
}

await sql.transaction([sql.query("TRUNCATE voters"), sql.query("UPDATE tallies SET votes = 0")]);
console.log("Votes cleared. Members and ballot options are unchanged.");
