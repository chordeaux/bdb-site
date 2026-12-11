import { beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { ensureSchema, pgliteAdapter, replaceMembers, type VoteDb } from "../db";
import { recordVote } from "../vote";
import { getResults, getTurnout, isResultsAdmin } from "../results";

const label = (id: string) => ({ "list-a": "List A", "list-b": "List B", blank: "Blank vote" })[id] ?? null;

let db: VoteDb;
beforeEach(async () => {
  db = pgliteAdapter(new PGlite());
  await ensureSchema(db, ["list-a", "list-b", "blank"]);
  await replaceMembers(
    db,
    ["a", "b", "c", "d"].map((x) => ({ email: `${x}@s.fr`, first_name: x, last_name: x, year: "1A", birthdate: "" })),
  );
});

describe("isResultsAdmin", () => {
  it("only lets listed admins in", () => {
    const env = { VOTE_ADMIN_EMAILS: " Boss@s.fr , other@s.fr" };
    expect(isResultsAdmin("boss@s.fr", env)).toBe(true);
    expect(isResultsAdmin("eve@s.fr", env)).toBe(false);
    expect(isResultsAdmin(null, env)).toBe(false);
    expect(isResultsAdmin("boss@s.fr", {})).toBe(false);
  });
});

describe("results", () => {
  it("computes turnout and sorted shares", async () => {
    await recordVote(db, "k1", "list-b");
    await recordVote(db, "k2", "list-b");
    await recordVote(db, "k3", "blank");

    expect(await getTurnout(db)).toEqual({ members: 4, voters: 3, percent: 75 });

    const r = await getResults(db, label);
    expect(r.ballots).toBe(3);
    expect(r.consistent).toBe(true);
    expect(r.rows.map((x) => [x.label, x.votes])).toEqual([
      ["List B", 2],
      ["Blank vote", 1],
      ["List A", 0],
    ]);
    expect(r.rows[0].percent).toBeCloseTo(66.67, 1);
  });

  it("handles an election with no votes", async () => {
    const r = await getResults(db, label);
    expect(r.ballots).toBe(0);
    expect(r.rows.every((x) => x.percent === 0)).toBe(true);
  });
});
