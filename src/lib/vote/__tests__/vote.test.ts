import { beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { ensureSchema, pgliteAdapter, type VoteDb } from "../db";
import { castVote, hasVoted, recordVote, type CastVoteInput } from "../vote";
import { parseSchedule } from "../config";

const CHOICES = ["list-a", "list-b", "blank"] as const;

async function freshDb(): Promise<VoteDb> {
  const db = pgliteAdapter(new PGlite());
  await ensureSchema(db, CHOICES);
  return db;
}

async function tallies(db: VoteDb) {
  const rows = await db.query<{ choice_id: string; votes: number }>(
    "SELECT choice_id, votes FROM tallies ORDER BY choice_id",
  );
  return Object.fromEntries(rows.map((r) => [r.choice_id, Number(r.votes)]));
}

async function voterCount(db: VoteDb) {
  const [row] = await db.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM voters");
  return Number(row.n);
}

describe("ensureSchema", () => {
  it("is idempotent and does not reset existing counts", async () => {
    const db = await freshDb();
    await recordVote(db, "alice@x.fr", "list-a");
    await ensureSchema(db, CHOICES);
    expect((await tallies(db))["list-a"]).toBe(1);
  });

  it("stores no link between voter and choice, and no timestamps", async () => {
    const db = await freshDb();
    const cols = await db.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name FROM information_schema.columns
       WHERE table_name IN ('voters','tallies') ORDER BY table_name, column_name`,
    );
    expect(cols).toEqual([
      { table_name: "tallies", column_name: "choice_id" },
      { table_name: "tallies", column_name: "votes" },
      { table_name: "voters", column_name: "member_id" },
    ]);
  });
});

describe("recordVote", () => {
  let db: VoteDb;
  beforeEach(async () => {
    db = await freshDb();
  });

  it("records a first vote", async () => {
    await expect(recordVote(db, "alice@x.fr", "list-a")).resolves.toBe("recorded");
    expect(await tallies(db)).toEqual({ blank: 0, "list-a": 1, "list-b": 0 });
    expect(await hasVoted(db, "alice@x.fr")).toBe(true);
  });

  it("rejects a second vote and leaves counts unchanged", async () => {
    await recordVote(db, "alice@x.fr", "list-a");
    await expect(recordVote(db, "alice@x.fr", "list-b")).resolves.toBe("already_voted");
    expect(await tallies(db)).toEqual({ blank: 0, "list-a": 1, "list-b": 0 });
    expect(await voterCount(db)).toBe(1);
  });

  it("writes nothing for an unknown choice", async () => {
    await expect(recordVote(db, "alice@x.fr", "list-zzz")).resolves.toBe("invalid_choice");
    expect(await hasVoted(db, "alice@x.fr")).toBe(false);
    expect(await voterCount(db)).toBe(0);
  });

  // NOTE: PGlite is single-connection, so these run serialised. This proves the
  // statement is idempotent; the cross-connection race guarantee comes from the
  // PRIMARY KEY + ON CONFLICT semantics of real Postgres (Neon).
  it("is idempotent under many back-to-back requests from the same member", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => recordVote(db, "alice@x.fr", i % 2 ? "list-a" : "list-b")),
    );
    expect(results.filter((r) => r === "recorded")).toHaveLength(1);
    const t = await tallies(db);
    expect(t["list-a"] + t["list-b"]).toBe(1);
    expect(await voterCount(db)).toBe(1);
  });

  it("counts different members independently", async () => {
    await recordVote(db, "a@x.fr", "list-a");
    await recordVote(db, "b@x.fr", "list-a");
    await recordVote(db, "c@x.fr", "blank");
    expect(await tallies(db)).toEqual({ blank: 1, "list-a": 2, "list-b": 0 });
  });
});

describe("castVote", () => {
  const schedule = parseSchedule({
    VOTE_OPENS_AT: "2026-12-01T09:00:00+01:00",
    VOTE_CLOSES_AT: "2026-12-03T18:00:00+01:00",
  });
  const OPEN_NOW = new Date("2026-12-02T12:00:00Z");
  let db: VoteDb;

  const input = (over: Partial<CastVoteInput> = {}): CastVoteInput => ({
    db,
    now: OPEN_NOW,
    schedule,
    memberId: "alice@x.fr",
    toVoterKey: (id) => `key:${id}`,
    isMember: async () => true,
    validChoiceIds: CHOICES,
    choiceId: "list-a",
    ...over,
  });

  beforeEach(async () => {
    db = await freshDb();
  });

  it("records a valid vote", async () => {
    await expect(castVote(input())).resolves.toEqual({ ok: true });
    expect((await tallies(db))["list-a"]).toBe(1);
  });

  it("refuses before opening and after closing", async () => {
    await expect(castVote(input({ now: new Date("2026-11-30T00:00:00Z") }))).resolves.toEqual({ ok: false, error: "closed" });
    await expect(castVote(input({ now: new Date("2026-12-04T00:00:00Z") }))).resolves.toEqual({ ok: false, error: "closed" });
    expect(await voterCount(db)).toBe(0);
  });

  it("refuses when not signed in", async () => {
    await expect(castVote(input({ memberId: null }))).resolves.toEqual({ ok: false, error: "unauthenticated" });
  });

  it("refuses non-members without touching the database", async () => {
    const spy = vi.spyOn(db, "query");
    await expect(castVote(input({ isMember: async () => false }))).resolves.toEqual({ ok: false, error: "not_member" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("refuses choices not on the ballot, even if present in the DB", async () => {
    await expect(castVote(input({ choiceId: "list-b", validChoiceIds: ["list-a", "blank"] }))).resolves.toEqual({
      ok: false,
      error: "invalid_choice",
    });
    for (const bad of [undefined, null, 42, "", "'; DROP TABLE voters; --"]) {
      await expect(castVote(input({ choiceId: bad }))).resolves.toEqual({ ok: false, error: "invalid_choice" });
    }
    expect(await voterCount(db)).toBe(0);
  });

  it("refuses a second vote", async () => {
    await castVote(input());
    await expect(castVote(input({ choiceId: "blank" }))).resolves.toEqual({ ok: false, error: "already_voted" });
  });

  it("stores the voter key, never the raw member id", async () => {
    await castVote(input());
    expect(await hasVoted(db, "key:alice@x.fr")).toBe(true);
    expect(await hasVoted(db, "alice@x.fr")).toBe(false);
  });

  it("reports a ballot option missing from the DB as a configuration problem", async () => {
    await expect(castVote(input({ choiceId: "list-new", validChoiceIds: [...CHOICES, "list-new"] }))).resolves.toEqual({
      ok: false,
      error: "ballot_misconfigured",
    });
    expect(await voterCount(db)).toBe(0);
  });
});
