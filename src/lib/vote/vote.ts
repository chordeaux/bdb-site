import type { VoteDb } from "./db";
import { getVotingPhase, type VoteSchedule } from "./config";

export type RecordVoteResult = "recorded" | "already_voted" | "invalid_choice";

/**
 * Records a vote in ONE atomic statement: the voter row is inserted only if the
 * choice exists and the member hasn't voted (PK conflict → nothing inserted),
 * and the tally is incremented only if that insert happened.
 */
export async function recordVote(db: VoteDb, memberId: string, choiceId: string): Promise<RecordVoteResult> {
  const rows = await db.query(
    `WITH ins AS (
       INSERT INTO voters (member_id)
       SELECT $1 WHERE EXISTS (SELECT 1 FROM tallies WHERE choice_id = $2)
       ON CONFLICT DO NOTHING
       RETURNING 1
     )
     UPDATE tallies SET votes = votes + 1
     WHERE choice_id = $2 AND EXISTS (SELECT 1 FROM ins)
     RETURNING 1`,
    [memberId, choiceId],
  );
  if (rows.length === 1) return "recorded";
  return (await hasVoted(db, memberId)) ? "already_voted" : "invalid_choice";
}

export async function hasVoted(db: VoteDb, memberId: string): Promise<boolean> {
  const rows = await db.query(`SELECT 1 FROM voters WHERE member_id = $1`, [memberId]);
  return rows.length > 0;
}

export type CastVoteError =
  | "closed"
  | "unauthenticated"
  | "not_member"
  | "invalid_choice"
  | "already_voted"
  | "ballot_misconfigured";
export type CastVoteResult = { ok: true } | { ok: false; error: CastVoteError };

export interface CastVoteInput {
  db: VoteDb;
  now: Date;
  schedule: VoteSchedule;
  memberId: string | null;
  /** Maps a member id to the key stored in `voters` (HMAC — see `voterKey`). */
  toVoterKey: (memberId: string) => string;
  isMember: (memberId: string) => Promise<boolean>;
  validChoiceIds: readonly string[];
  choiceId: unknown;
}

/** All server-side checks, in order. Never trust the client. */
export async function castVote(input: CastVoteInput): Promise<CastVoteResult> {
  const { db, now, schedule, memberId, validChoiceIds, choiceId } = input;

  if (getVotingPhase(now, schedule) !== "open") return { ok: false, error: "closed" };
  if (!memberId) return { ok: false, error: "unauthenticated" };
  if (typeof choiceId !== "string" || !validChoiceIds.includes(choiceId)) {
    return { ok: false, error: "invalid_choice" };
  }
  if (!(await input.isMember(memberId))) return { ok: false, error: "not_member" };

  const result = await recordVote(db, input.toVoterKey(memberId), choiceId);
  if (result === "recorded") return { ok: true };
  // The choice passed the allowlist, so a missing tally row means the DB wasn't seeded.
  if (result === "invalid_choice") return { ok: false, error: "ballot_misconfigured" };
  return { ok: false, error: result };
}
