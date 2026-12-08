import "server-only";
import { cookies } from "next/headers";
import { createSessionToken, verifySessionToken, SESSION_TTL_MS } from "./session";

/**
 * Session handling for /vote.
 *
 * PLACEHOLDER AUTH: how a member proves who they are (the sign-in step in
 * `app/vote/actions.ts`) is temporary until the BDB auth system is wired in.
 * Whatever it becomes, it should end by calling `startSession(memberId)`
 * with a stable member identifier — everything downstream stays the same.
 */

const COOKIE_NAME = "bdb_vote_session";

export async function getSessionMemberId(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  return verifySessionToken(token, process.env.VOTE_SESSION_SECRET, new Date())?.memberId ?? null;
}

export async function startSession(memberId: string): Promise<void> {
  const token = createSessionToken(memberId, process.env.VOTE_SESSION_SECRET, new Date());
  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/vote",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  store.delete({ name: COOKIE_NAME, path: "/vote" });
}
