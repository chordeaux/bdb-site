import type { VoteDb } from "./db";

type Env = Record<string, string | undefined>;

/** Who may open /vote/results: VOTE_ADMIN_EMAILS (comma-separated, as shown in "Signed in as"). */
export function isResultsAdmin(memberId: string | null, env: Env): boolean {
  if (!memberId) return false;
  const admins = (env.VOTE_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(memberId.trim().toLowerCase());
}

export interface ResultRow {
  choiceId: string;
  label: string;
  votes: number;
  /** Share of ballots cast, 0–100. */
  percent: number;
}

export interface Turnout {
  members: number;
  voters: number;
  /** voters / members, 0–100 (0 when there are no members). */
  percent: number;
}

export interface Results extends Turnout {
  rows: ResultRow[];
  ballots: number;
  /** Should always be true: one tally increment per voter row. */
  consistent: boolean;
}

/** Live turnout — safe to show while voting is open (counts only, never choices). */
export async function getTurnout(db: VoteDb): Promise<Turnout> {
  const [m] = await db.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM members`);
  const [v] = await db.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM voters`);
  const members = Number(m?.n ?? 0);
  const voters = Number(v?.n ?? 0);
  return { members, voters, percent: members ? (100 * voters) / members : 0 };
}

/** Full results. Only call after voting has closed (live tallies can de-anonymise voters). */
export async function getResults(db: VoteDb, labelOf: (id: string) => string | null): Promise<Results> {
  const turnout = await getTurnout(db);
  const tallies = await db.query<{ choice_id: string; votes: number }>(`SELECT choice_id, votes FROM tallies`);
  const ballots = tallies.reduce((s, t) => s + Number(t.votes), 0);
  const rows = tallies
    .map((t) => ({
      choiceId: t.choice_id,
      label: labelOf(t.choice_id) ?? t.choice_id,
      votes: Number(t.votes),
      percent: ballots ? (100 * Number(t.votes)) / ballots : 0,
    }))
    .sort((a, b) => b.votes - a.votes || a.label.localeCompare(b.label));
  return { ...turnout, rows, ballots, consistent: ballots === turnout.voters };
}
