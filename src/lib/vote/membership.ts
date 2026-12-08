import { isMockAuthEnabled } from "./config";

type Env = Record<string, string | undefined>;

/**
 * PLACEHOLDER — replace with a lookup against the real BDB member system
 * (e.g. the my.bdbcs.fr portal) once its API is known.
 *
 * Currently: only when VOTE_MOCK_AUTH=true, a member is anyone listed in
 * VOTE_MOCK_MEMBERS (comma-separated emails). Otherwise fails closed.
 */
export async function isMember(memberId: string, env: Env = process.env): Promise<boolean> {
  if (!isMockAuthEnabled(env) || !memberId) return false;
  const members = (env.VOTE_MOCK_MEMBERS ?? "")
    .split(",")
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean);
  return members.includes(memberId.toLowerCase());
}
