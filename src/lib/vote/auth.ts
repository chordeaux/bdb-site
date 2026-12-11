import "server-only";
import { cookies } from "next/headers";
import { createSessionToken, verifySessionToken, SESSION_TTL_MS } from "./session";
import { LOGIN_STATE_TTL_MS, openPendingLogin, sealPendingLogin, type PendingLogin } from "./login-state";

/**
 * Session handling for /vote.
 *
 * Members prove who they are with the school login (ViaRezo OIDC, `app/vote/login` →
 * `app/vote/callback`), or with the mock email form in test mode (`app/vote/actions.ts`).
 * Both end by calling `startSession(memberId)` with the lowercased email —
 * everything downstream stays the same.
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

// --- School login (OIDC) round-trip ---------------------------------------

const LOGIN_COOKIE_NAME = "bdb_vote_login";

/** Remember state/nonce/PKCE verifier while the browser is away at the school login page. */
export async function startPendingLogin(pending: PendingLogin): Promise<void> {
  const store = await cookies();
  store.set(LOGIN_COOKIE_NAME, sealPendingLogin(pending, process.env.VOTE_SESSION_SECRET, new Date()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // "lax" so the cookie comes back on the top-level redirect from the school login page.
    sameSite: "lax",
    path: "/vote",
    maxAge: LOGIN_STATE_TTL_MS / 1000,
  });
}

/** Read and clear the pending login (single use). Null if missing, tampered or expired. */
export async function takePendingLogin(): Promise<PendingLogin | null> {
  const store = await cookies();
  const token = store.get(LOGIN_COOKIE_NAME)?.value;
  store.delete({ name: LOGIN_COOKIE_NAME, path: "/vote" });
  return openPendingLogin(token, process.env.VOTE_SESSION_SECRET, new Date());
}
