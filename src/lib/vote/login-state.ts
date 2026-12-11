import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * State carried across the ViaRezo redirect (OIDC state, nonce, PKCE verifier),
 * kept in a short-lived signed cookie: `base64url(payload).base64url(hmac)`.
 * Pure functions so they can be unit-tested; cookie handling lives in auth.ts.
 */

/** Where to land after a school login: the ballot, or the admin results page. */
export const RETURN_PATHS = ["/vote", "/vote/results"] as const;
export type ReturnPath = (typeof RETURN_PATHS)[number];

export function toReturnPath(value: unknown): ReturnPath {
  return RETURN_PATHS.includes(value as ReturnPath) ? (value as ReturnPath) : "/vote";
}

export interface PendingLogin {
  state: string;
  nonce: string;
  codeVerifier: string;
  returnTo: ReturnPath;
}

export const LOGIN_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes to complete the school login

const MIN_SECRET_LENGTH = 32;

// Domain-separated from session tokens, so one can never be replayed as the other.
function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(`oidc-login.${body}`).digest("base64url");
}

export function sealPendingLogin(pending: PendingLogin, secret: string | undefined, now: Date): string {
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`VOTE_SESSION_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters`);
  }
  const body = Buffer.from(JSON.stringify({ ...pending, exp: now.getTime() + LOGIN_STATE_TTL_MS })).toString(
    "base64url",
  );
  return `${body}.${sign(body, secret)}`;
}

export function openPendingLogin(token: string | undefined, secret: string | undefined, now: Date): PendingLogin | null {
  if (!token || !secret || secret.length < MIN_SECRET_LENGTH) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;

  const expected = Buffer.from(sign(body, secret));
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
    if (typeof p.exp !== "number" || p.exp <= now.getTime()) return null;
    if (typeof p.state !== "string" || typeof p.nonce !== "string" || typeof p.codeVerifier !== "string") return null;
    return { state: p.state, nonce: p.nonce, codeVerifier: p.codeVerifier, returnTo: toReturnPath(p.returnTo) };
  } catch {
    return null;
  }
}

/** Why a school login didn't complete; passed back to /vote as `?login=<code>`. */
export const LOGIN_ERRORS = {
  cancelled: "Sign-in was cancelled.",
  expired: "Your sign-in took too long or was interrupted. Please try again.",
  closed: "Voting is not open right now.",
  no_email: "Your school account didn't share your email or name, so we can't check your membership. Please contact the BDB.",
  failed: "Sign-in failed. Please try again.",
  unavailable: "Member login isn't available yet.",
} as const;

export type LoginError = keyof typeof LOGIN_ERRORS;

export function loginErrorMessage(code: unknown): string | null {
  return typeof code === "string" && Object.hasOwn(LOGIN_ERRORS, code) ? LOGIN_ERRORS[code as LoginError] : null;
}
