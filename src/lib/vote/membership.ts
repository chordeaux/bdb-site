import { isMockAuthEnabled } from "./config";
import type { VoteDb } from "./db";
import { matchMember, type Member, type SchoolIdentity } from "./members";

type Env = Record<string, string | undefined>;

/**
 * Membership = being in the `members` table (cotisants, imported from data/members.csv).
 *
 * The session's member id is the member's email *as written in the list* (see
 * `resolveMemberId`), so this is a plain lookup. In test mode (VOTE_MOCK_AUTH=true)
 * emails in VOTE_MOCK_MEMBERS count too.
 */
export async function isMember(memberId: string, db: VoteDb, env: Env = process.env): Promise<boolean> {
  const id = memberId.trim().toLowerCase();
  if (!id) return false;
  if (isMockAuthEnabled(env)) {
    const mock = (env.VOTE_MOCK_MEMBERS ?? "").split(",").map((m) => m.trim().toLowerCase());
    if (mock.includes(id)) return true;
  }
  const rows = await db.query(`SELECT 1 FROM members WHERE email = $1`, [id]);
  return rows.length > 0;
}

/**
 * After a school login: which id should the session carry?
 * - a member (matched by email, or by name when the listed email was guessed wrong) → the listed email,
 *   so each membership gets exactly one vote whatever address the school login reports;
 * - anyone else → their school email (they'll see "Membership required");
 * - null if the login gave us nothing to identify them with.
 */
export async function resolveMemberId(identity: SchoolIdentity, db: VoteDb): Promise<string | null> {
  const members = await db.query<Member>(`SELECT email, first_name, last_name, year, birthdate FROM members`);
  const match = matchMember(identity, members);
  // How the login was matched — never the person's identity.
  console.info(
    match
      ? `[vote] member matched by ${match.via}`
      : `[vote] no member match (has email: ${!!identity.email}, given: ${!!identity.givenName}, family: ${!!identity.familyName}, full name: ${!!identity.fullName})`,
  );
  return match?.member.email ?? identity.email?.trim().toLowerCase() ?? null;
}
